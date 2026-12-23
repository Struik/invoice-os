package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Advisory is the part of a GitHub repository security advisory that the release watch reads.
type Advisory struct {
	GHSA            string `json:"ghsa_id"`
	PublishedAt     string `json:"published_at"`
	Vulnerabilities []struct {
		Range string `json:"vulnerable_version_range"`
	} `json:"vulnerabilities"`
}

// ReadAdvisories decodes the stream `gh api --paginate` prints: one JSON array per page.
func ReadAdvisories(r io.Reader) ([]Advisory, error) {
	var all []Advisory
	dec := json.NewDecoder(r)
	for {
		var page []Advisory
		err := dec.Decode(&page)
		if errors.Is(err, io.EOF) {
			return all, nil
		}
		if err != nil {
			return nil, fmt.Errorf("advisories: %v", err)
		}
		all = append(all, page...)
	}
}

// Affecting returns the sorted, unique GHSA ids of the advisories that affect pin.
//
// An advisory affects pin when one of its version ranges holds pin, whatever its date. When an
// advisory has no range, or a range that does not parse, it also affects pin when it was
// published after pinnedAt: the date is the fallback for an advisory the watch cannot read.
func Affecting(advs []Advisory, pin string, pinnedAt time.Time) ([]string, error) {
	pv, ok := parseVersion(pin)
	if !ok {
		return nil, fmt.Errorf("pinned tag %q is not a vMAJOR.MINOR.PATCH version", pin)
	}
	seen := map[string]bool{}
	for _, a := range advs {
		held, unread := false, len(a.Vulnerabilities) == 0
		for _, v := range a.Vulnerabilities {
			h, ok := rangeHolds(v.Range, pv)
			if !ok {
				unread = true
				continue
			}
			held = held || h
		}
		if !held && unread {
			at, err := time.Parse(time.RFC3339, a.PublishedAt)
			if err != nil {
				return nil, fmt.Errorf("advisory %s: published_at %q: %v", a.GHSA, a.PublishedAt, err)
			}
			held = at.After(pinnedAt)
		}
		if held {
			seen[a.GHSA] = true
		}
	}
	ids := make([]string, 0, len(seen))
	for id := range seen {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	return ids, nil
}

type version [3]int

var versionRE = regexp.MustCompile(`^v?(\d+)\.(\d+)\.(\d+)$`)

func parseVersion(s string) (version, bool) {
	m := versionRE.FindStringSubmatch(strings.TrimSpace(s))
	if m == nil {
		return version{}, false
	}
	var v version
	for i := range v {
		n, err := strconv.Atoi(m[i+1])
		if err != nil {
			return version{}, false
		}
		v[i] = n
	}
	return v, true
}

func (v version) cmp(w version) int {
	for i := range v {
		if v[i] != w[i] {
			if v[i] < w[i] {
				return -1
			}
			return 1
		}
	}
	return 0
}

var comparatorRE = regexp.MustCompile(`^(<=|>=|<|>|=)?\s*(\S+)$`)

// rangeHolds reports whether v lies in a vulnerable_version_range, and whether the range parsed.
// It reads the shapes supabase/auth advisories use: comparators joined by commas ("< 2.200.0",
// ">= 2.0.0, < 2.1.3", "<2.47.0"), an inclusive hyphen range ("v2.67.1-v2.163.0") and a bare
// version. A "v" before a version is optional.
func rangeHolds(r string, v version) (held, ok bool) {
	r = strings.TrimSpace(r)
	if r == "" {
		return false, false
	}
	if lo, hi, found := strings.Cut(r, "-"); found && !strings.ContainsAny(r, "<>=,") {
		l, okL := parseVersion(lo)
		h, okH := parseVersion(hi)
		if !okL || !okH {
			return false, false
		}
		return v.cmp(l) >= 0 && v.cmp(h) <= 0, true
	}
	held = true
	for _, part := range strings.Split(r, ",") {
		m := comparatorRE.FindStringSubmatch(strings.TrimSpace(part))
		if m == nil {
			return false, false
		}
		bound, okB := parseVersion(m[2])
		if !okB {
			return false, false
		}
		c := v.cmp(bound)
		switch m[1] {
		case "<":
			held = held && c < 0
		case "<=":
			held = held && c <= 0
		case ">":
			held = held && c > 0
		case ">=":
			held = held && c >= 0
		default:
			held = held && c == 0
		}
	}
	return held, true
}
