package main

import (
	"slices"
	"strings"
	"testing"
	"time"
)

func TestRangeHolds_TheShapesSupabaseAuthAdvisoriesUse(t *testing.T) {
	t.Parallel()
	pin := version{2, 200, 0}
	for _, c := range []struct {
		r          string
		held, read bool
	}{
		// The ranges published on supabase/auth advisories up to 2026-12-23.
		{"< 2.200.0", false, true},
		{"<= v2.198.0", false, true},
		{"< 2.185.0", false, true},
		{"v2.67.1-v2.163.0", false, true},
		{"<2.47.0", false, true},
		{"2.1.11-2.5.6", false, true},
		// Ranges that hold the pin.
		{"< 2.201.0", true, true},
		{"<= v2.200.0", true, true},
		{">= 2.199.0, < 2.201.0", true, true},
		{"v2.190.0-v2.200.0", true, true},
		{"= 2.200.0", true, true},
		{"2.200.0", true, true},
		{">2.199.9", true, true},
		// Ranges that leave it out.
		{">= 2.199.0, < 2.200.0", false, true},
		{"> 2.200.0", false, true},
		{"2.199.0", false, true},
		// Ranges the watch cannot read.
		{"", false, false},
		{"all versions", false, false},
		{"< 2.200", false, false},
		{"< 2.200.0-rc1", false, false},
		{"< 2.200.0,", false, false},
		{"2.1.11-latest", false, false},
	} {
		held, read := rangeHolds(c.r, pin)
		if held != c.held || read != c.read {
			t.Errorf("rangeHolds(%q, v2.200.0) = (%v, %v), want (%v, %v)", c.r, held, read, c.held, c.read)
		}
	}
}

func TestAffecting_ARangeDecidesAndTheDateIsTheFallback(t *testing.T) {
	t.Parallel()
	pinnedAt := time.Date(2026, 12, 17, 11, 10, 53, 0, time.UTC)
	advs, err := ReadAdvisories(strings.NewReader(`[
		{"ghsa_id":"GHSA-new-fixed","published_at":"2026-12-21T14:34:11Z","vulnerabilities":[{"vulnerable_version_range":"< 2.200.0"}]},
		{"ghsa_id":"GHSA-old-holds","published_at":"2026-03-11T08:25:57Z","vulnerabilities":[{"vulnerable_version_range":"< 2.201.0"}]},
		{"ghsa_id":"GHSA-new-norange","published_at":"2026-12-20T00:00:00Z","vulnerabilities":[]},
		{"ghsa_id":"GHSA-old-norange","published_at":"2026-03-11T08:25:57Z"}
	]
	[
		{"ghsa_id":"GHSA-new-mixed","published_at":"2026-12-22T00:00:00Z","vulnerabilities":[{"vulnerable_version_range":"< 2.199.0"},{"vulnerable_version_range":"unknown"}]},
		{"ghsa_id":"GHSA-old-mixed","published_at":"2026-03-11T08:25:57Z","vulnerabilities":[{"vulnerable_version_range":"< 2.199.0"},{"vulnerable_version_range":"unknown"}]},
		{"ghsa_id":"GHSA-old-holds","published_at":"2026-03-11T08:25:57Z","vulnerabilities":[{"vulnerable_version_range":"< 2.201.0"}]}
	]`))
	if err != nil {
		t.Fatal(err)
	}
	got, err := Affecting(advs, "v2.200.0", pinnedAt)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"GHSA-new-mixed", "GHSA-new-norange", "GHSA-old-holds"}
	if !slices.Equal(got, want) {
		t.Errorf("Affecting = %q, want %q", got, want)
	}
}

func TestAffecting_RefusesWhatItCannotJudge(t *testing.T) {
	t.Parallel()
	at := time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC)
	if _, err := Affecting(nil, "latest", at); err == nil {
		t.Error("Affecting accepted the pin \"latest\"")
	}
	bad := []Advisory{{GHSA: "GHSA-x", PublishedAt: "yesterday"}}
	if _, err := Affecting(bad, "v2.200.0", at); err == nil {
		t.Error("Affecting accepted an unreadable published_at on an advisory with no range")
	}
	if _, err := ReadAdvisories(strings.NewReader(`[{"ghsa_id":`)); err == nil {
		t.Error("ReadAdvisories accepted a cut page")
	}
	advs, err := ReadAdvisories(strings.NewReader(""))
	if err != nil || len(advs) != 0 {
		t.Errorf("ReadAdvisories(empty) = %v, %v; want none and no error", advs, err)
	}
}
