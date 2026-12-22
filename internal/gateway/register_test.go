package gateway

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"github.com/SimonOsipov/invoice-os/internal/accountmail"
)

// GoTrue v2.200.0 fixtures. Errors use the initial-API-version HTTPError shape
// {"code","error_code","msg"} (internal/api/apierrors/apierrors.go, HTTPError).
const (
	// internal/api/signup.go, Signup: sendJSON(w, 200, user) with autoconfirm off.
	gtNewUser = `{"id":"7f3c2a1e-0b7d-4f51-9a0e-5d1c2b3a4e5f","aud":"authenticated","role":"authenticated","email":"new@corp.example","phone":"","confirmation_sent_at":"2026-09-24T10:00:00Z","app_metadata":{"provider":"email","providers":["email"]},"user_metadata":{},"identities":[{"identity_id":"0d9e8f7a-6b5c-4d3e-2f1a-0b9c8d7e6f5a","id":"7f3c2a1e-0b7d-4f51-9a0e-5d1c2b3a4e5f","user_id":"7f3c2a1e-0b7d-4f51-9a0e-5d1c2b3a4e5f","provider":"email"}],"created_at":"2026-09-24T10:00:00Z","updated_at":"2026-09-24T10:00:00Z","is_anonymous":false}`
	// internal/api/signup.go, UserExistsError branch: sendJSON(w, 200, sanitizeUser(...)) for a confirmed address.
	gtSanitizedUser = `{"id":"c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f","aud":"authenticated","role":"","email":"known@corp.example","phone":"","confirmation_sent_at":"2026-09-24T10:00:00Z","app_metadata":{"provider":"email","providers":["email"]},"user_metadata":{},"identities":[],"created_at":"2026-09-24T10:00:00Z","updated_at":"2026-09-24T10:00:00Z","is_anonymous":false}`
	// internal/api/mail.go, validateSentWithinFrequencyLimit; msg from internal/api/errors.go, generateFrequencyLimitErrorMessage.
	gtOverEmailSendRateLimit = `{"code":429,"error_code":"over_email_send_rate_limit","msg":"For security purposes, you can only request this after 42 seconds."}`
	// internal/api/signup.go, UserExistsError branch under Mailer.Autoconfirm.
	gtUserAlreadyExists = `{"code":422,"error_code":"user_already_exists","msg":"User already registered"}`
	// internal/api/mail.go (NewUnprocessableEntityError(ErrorCodeEmailExists, DuplicateEmailMsg)); msg from internal/api/errors.go.
	gtEmailExists = `{"code":422,"error_code":"email_exists","msg":"A user with this email address has already been registered"}`
	// internal/api/mail.go, validateEmail: format check failure.
	gtValidationFailed = `{"code":400,"error_code":"validation_failed","msg":"Unable to validate email address: invalid format"}`
	// internal/api/errors.go, handleResponseErrorWeakPassword (initial version); msg from internal/api/password.go.
	gtWeakPassword = `{"code":422,"error_code":"weak_password","msg":"Password should be at least 6 characters.","weak_password":{"reasons":["length"]}}`
	// internal/api/mail.go, sendEmail: validateclient.ErrInvalidEmailAddress branch.
	gtEmailAddressInvalid = `{"code":400,"error_code":"email_address_invalid","msg":"Email address \"new@corp.example\" is invalid"}`
	// internal/api/signup.go, Signup: config.DisableSignup.
	gtSignupDisabled = `{"code":422,"error_code":"signup_disabled","msg":"Signups not allowed for this instance"}`
	// internal/api/middleware.go, limitHandler.
	gtOverRequestRateLimit = `{"code":429,"error_code":"over_request_rate_limit","msg":"Request rate limit reached"}`
	// internal/api/apierrors/apierrors.go, NewInternalServerError; error_id set for 5xx in internal/api/errors.go.
	gtInternal = `{"code":500,"error_code":"unexpected_failure","msg":"Internal server error","error_id":"req-1"}`
	// Measured on v2.197.0: the loser of two concurrent signups for one address.
	gtDuplicateKey = `{"code":"23505","message":"duplicate key value violates unique constraint \"users_email_partial_key\""}`
	// A 5xx carrying some other SQLSTATE.
	gtOtherSQLState = `{"code":"40001","message":"could not serialize access due to concurrent update"}`
	// internal/api/verify.go, verifyTokenHash: expired or unknown email link.
	gtOTPExpired = `{"code":403,"error_code":"otp_expired","msg":"Email link is invalid or has expired"}`
)

const (
	regEmail     = "new@corp.example"
	regPassword  = "Corr3ct-Horse-Battery"
	verifyToken  = "verify-token-hash-value-q7"
	sessionAT    = "eyJhbGciOiJFUzI1NiJ9.access-token-value.sig"
	sessionRT    = "refresh-token-value-4q2x"
	siteURLValue = "https://site.example"
)

// internal/api/verify.go, Verify (POST): 200 with a session for a signup token_hash.
var gtSession = `{"access_token":"` + sessionAT + `","token_type":"bearer","expires_in":3600,"expires_at":1790000000,"refresh_token":"` + sessionRT + `","user":{"id":"7f3c2a1e-0b7d-4f51-9a0e-5d1c2b3a4e5f","email":"new@corp.example","email_confirmed_at":"2026-09-24T10:05:00Z"}}`

type gotrueCall struct {
	Method, Path string
	Body         []byte
	// Address is every X-User-Address value the call carried.
	Address []string
}

// fakeGoTrue answers every request with status and body, recording each call.
// A non-nil settings answers GET /settings instead.
type fakeGoTrue struct {
	URL      *url.URL
	mu       sync.Mutex
	calls    []gotrueCall
	settings http.HandlerFunc
}

func newFakeGoTrue(t *testing.T, status int, body string) *fakeGoTrue {
	t.Helper()
	f := &fakeGoTrue{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		f.mu.Lock()
		f.calls = append(f.calls, gotrueCall{r.Method, r.URL.Path, b, gaAddress(r)})
		settings := f.settings
		f.mu.Unlock()
		if settings != nil && r.Method == http.MethodGet && r.URL.Path == "/settings" {
			settings(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	u, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatalf("parse fake url: %v", err)
	}
	f.URL = u
	return f
}

func (f *fakeGoTrue) Calls() []gotrueCall {
	f.mu.Lock()
	defer f.mu.Unlock()
	return slices.Clone(f.calls)
}

// deadAddr is port 1: bind(0) never hands it out and unprivileged processes cannot bind it.
const deadAddr = "127.0.0.1:1"

// closedURL is an address that refuses connections.
func closedURL(t *testing.T) *url.URL {
	t.Helper()
	c, err := net.DialTimeout("tcp", deadAddr, time.Second)
	if err == nil {
		_ = c.Close()
	}
	if !errors.Is(err, syscall.ECONNREFUSED) {
		t.Fatalf("dial %s = %v, want connection refused", deadAddr, err)
	}
	return &url.URL{Scheme: "http", Host: deadAddr}
}

func testClient() *http.Client {
	return &http.Client{
		Timeout:       5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
}

func captureLog() (*slog.Logger, *bytes.Buffer) {
	var buf bytes.Buffer
	return slog.New(slog.NewJSONHandler(&buf, &slog.HandlerOptions{Level: slog.LevelDebug})), &buf
}

func siteURL(t *testing.T) *url.URL {
	t.Helper()
	u, err := url.Parse(siteURLValue)
	if err != nil {
		t.Fatalf("parse site url: %v", err)
	}
	return u
}

func registerBody(email, password string) string {
	b, _ := json.Marshal(map[string]string{"email": email, "password": password})
	return string(b)
}

// pendingAnswer is one result of a pendingProbe.
type pendingAnswer struct {
	pending bool
	err     error
}

// pendingProbe answers its answers in order, then repeats the last, and records each address asked.
type pendingProbe struct {
	mu      sync.Mutex
	answers []pendingAnswer
	asked   []string
}

func probing(answers ...pendingAnswer) *pendingProbe { return &pendingProbe{answers: answers} }

func (p *pendingProbe) lookup(_ context.Context, email string) (bool, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	a := p.answers[min(len(p.asked), len(p.answers)-1)]
	p.asked = append(p.asked, email)
	return a.pending, a.err
}

func (p *pendingProbe) calls() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return slices.Clone(p.asked)
}

// noPendingInvite is the lookup of a tenancy with no invites.
func noPendingInvite(context.Context, string) (bool, error) { return false, nil }

var (
	invited   = pendingAnswer{pending: true}
	uninvited = pendingAnswer{}
	lookupErr = pendingAnswer{err: errors.New("pending invite lookup: tenancy answered 500")}
)

// registerWith serves one register request through a handler whose lookup is p.
func registerWith(t *testing.T, authURL *url.URL, p *pendingProbe, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	RegisterHandler(authURL, testClient(), 0, slog.New(slog.DiscardHandler), p.lookup, nil, false, nil).ServeHTTP(rec, req)
	return rec
}

func doRegister(t *testing.T, authURL *url.URL, log *slog.Logger, body string) *httptest.ResponseRecorder {
	t.Helper()
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	RegisterHandler(authURL, testClient(), 0, log, noPendingInvite, nil, false, nil).ServeHTTP(rec, req)
	return rec
}

func doVerify(t *testing.T, authURL, site *url.URL, log *slog.Logger, query string) *httptest.ResponseRecorder {
	t.Helper()
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	rec := httptest.NewRecorder()
	confirmHandler(t, authURL, site, testClient(), log, nil, lrThrottle(time.Now), true).ServeHTTP(rec, verifyRequest(context.Background(), query))
	return rec
}

// errorBody decodes an error response and requires the flat {"error": <string>} envelope.
func errorBody(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &m); err != nil {
		t.Fatalf("body %q is not JSON: %v", rec.Body.String(), err)
	}
	if keys := slices.Sorted(maps.Keys(m)); !slices.Equal(keys, []string{"error"}) {
		t.Fatalf("error body keys = %v, want exactly [error]: %s", keys, rec.Body.String())
	}
	s, ok := m["error"].(string)
	if !ok {
		t.Fatalf("error is %T, want string", m["error"])
	}
	return s
}

// logHasValue reports whether any JSON log record has a top-level attribute equal to v.
func logHasValue(buf *bytes.Buffer, v int) bool {
	for line := range strings.Lines(buf.String()) {
		var rec map[string]any
		if json.Unmarshal([]byte(line), &rec) != nil {
			continue
		}
		for _, a := range rec {
			if a == float64(v) || a == strconv.Itoa(v) {
				return true
			}
		}
	}
	return false
}

func requirePending202(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, want 202: %s", rec.Code, rec.Body.String())
	}
	var m map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &m); err != nil {
		t.Fatalf("body %q is not JSON: %v", rec.Body.String(), err)
	}
	if !maps.Equal(m, map[string]any{"status": "verification_pending"}) {
		t.Fatalf("body = %s, want exactly {\"status\":\"verification_pending\"}", rec.Body.String())
	}
}

func TestRegister_Pending202AndOnlySignupCalled(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	calls := fake.Calls()
	if len(calls) != 1 {
		t.Fatalf("GoTrue saw %d calls, want exactly 1: %+v", len(calls), calls)
	}
	if calls[0].Method != http.MethodPost || calls[0].Path != "/signup" {
		t.Errorf("GoTrue saw %s %s, want POST /signup", calls[0].Method, calls[0].Path)
	}
	var sent map[string]any
	if err := json.Unmarshal(calls[0].Body, &sent); err != nil {
		t.Fatalf("signup body %q is not JSON: %v", calls[0].Body, err)
	}
	if pw, _ := sent["password"].(string); len(sent) != 2 || sent["email"] != regEmail || !randomPasswordShape.MatchString(pw) {
		t.Errorf("signup body = %v, want exactly the email and a random password", sent)
	}
}

// A repeat or confirmed address must be indistinguishable from a new one.
func TestRegister_ExistingAccountLooksIdentical(t *testing.T) {
	baseline := doRegister(t, newFakeGoTrue(t, http.StatusOK, gtNewUser).URL, nil, registerBody(regEmail, regPassword))
	requirePending202(t, baseline)

	for _, c := range []struct {
		name   string
		status int
		body   string
	}{
		{"confirmed address, sanitized 200", http.StatusOK, gtSanitizedUser},
		{"unconfirmed repeat within 60s, 429 over_email_send_rate_limit", http.StatusTooManyRequests, gtOverEmailSendRateLimit},
		{"autoconfirm repeat, 422 user_already_exists", http.StatusUnprocessableEntity, gtUserAlreadyExists},
		{"422 email_exists", http.StatusUnprocessableEntity, gtEmailExists},
		{"concurrent duplicate, 500 SQLSTATE 23505", http.StatusInternalServerError, gtDuplicateKey},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, c.status, c.body)
			log, buf := captureLog()

			rec := doRegister(t, fake.URL, log, registerBody(regEmail, regPassword))

			if len(fake.Calls()) != 1 {
				t.Fatalf("GoTrue saw %d calls, want 1", len(fake.Calls()))
			}
			if rec.Code != baseline.Code {
				t.Errorf("status = %d, want %d (the new-account status)", rec.Code, baseline.Code)
			}
			if !bytes.Equal(rec.Body.Bytes(), baseline.Body.Bytes()) {
				t.Errorf("body = %q, want byte-equal to the new-account body %q", rec.Body.String(), baseline.Body.String())
			}
			if got, want := rec.Header().Get("Content-Type"), baseline.Header().Get("Content-Type"); got != want {
				t.Errorf("Content-Type = %q, want %q", got, want)
			}
			if c.status == http.StatusTooManyRequests || c.status == http.StatusInternalServerError {
				if n := strings.Count(buf.String(), `"level":"WARN"`); n != 1 {
					t.Errorf("WARN lines = %d, want exactly 1: %s", n, buf.String())
				}
				if strings.Contains(buf.String(), regEmail) {
					t.Errorf("log names the address: %s", buf.String())
				}
			}
		})
	}
}

func TestRegister_GoTrueErrorMapping(t *testing.T) {
	for _, c := range []struct {
		name       string
		status     int // GoTrue's; 0 = unreachable
		body       string
		wantStatus int
		wantError  string // "" = not asserted beyond the envelope
	}{
		{"validation_failed", http.StatusBadRequest, gtValidationFailed, http.StatusBadRequest, "Unable to validate email address: invalid format"},
		{"weak_password", http.StatusUnprocessableEntity, gtWeakPassword, http.StatusBadRequest, "Password should be at least 6 characters."},
		{"email_address_invalid", http.StatusBadRequest, gtEmailAddressInvalid, http.StatusBadRequest, `Email address "new@corp.example" is invalid`},
		{"signup_disabled", http.StatusUnprocessableEntity, gtSignupDisabled, http.StatusServiceUnavailable, "registration is closed"},
		{"over_request_rate_limit", http.StatusTooManyRequests, gtOverRequestRateLimit, http.StatusTooManyRequests, ""},
		{"500", http.StatusInternalServerError, gtInternal, http.StatusBadGateway, ""},
		{"500 other SQLSTATE", http.StatusInternalServerError, gtOtherSQLState, http.StatusBadGateway, ""},
		{"422 SQLSTATE 23505", http.StatusUnprocessableEntity, gtDuplicateKey, http.StatusBadGateway, ""},
		{"closed port", 0, "", http.StatusBadGateway, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			authURL := closedURL(t)
			var fake *fakeGoTrue
			if c.status != 0 {
				fake = newFakeGoTrue(t, c.status, c.body)
				authURL = fake.URL
			}

			rec := doRegister(t, authURL, nil, registerBody(regEmail, regPassword))

			if fake != nil && len(fake.Calls()) != 1 {
				t.Fatalf("GoTrue saw %d calls, want 1", len(fake.Calls()))
			}
			if rec.Code != c.wantStatus {
				t.Fatalf("status = %d, want %d: %s", rec.Code, c.wantStatus, rec.Body.String())
			}
			got := errorBody(t, rec)
			if c.wantError != "" && got != c.wantError {
				t.Errorf("error = %q, want %q", got, c.wantError)
			}
		})
	}
}

func TestRegister_BadBody400NoUpstreamCall(t *testing.T) {
	for _, c := range []struct{ name, body string }{
		{"malformed JSON", `{"email":`},
		{"empty email", registerBody("", regPassword)},
		{"missing email", `{"password":"` + regPassword + `"}`},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

			rec := doRegister(t, fake.URL, nil, c.body)

			if rec.Code != http.StatusBadRequest {
				t.Errorf("status = %d, want 400: %s", rec.Code, rec.Body.String())
			} else if msg := errorBody(t, rec); msg == "" {
				t.Error("400 carries an empty error message")
			}
			if n := len(fake.Calls()); n != 0 {
				t.Errorf("GoTrue saw %d calls, want 0", n)
			}
		})
	}
}

func TestRegister_NeverLeaksUserID(t *testing.T) {
	const userID = "7f3c2a1e-0b7d-4f51-9a0e-5d1c2b3a4e5f"
	if !strings.Contains(gtNewUser, userID) {
		t.Fatal("fixture lost the user id this test looks for")
	}
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	for _, needle := range []string{userID, "authenticated", "confirmation_sent_at", "identities"} {
		if strings.Contains(rec.Body.String(), needle) {
			t.Errorf("response body carries GoTrue's %q: %s", needle, rec.Body.String())
		}
	}
}

// AUTH_URL may carry a path prefix; both calls join under it.
func TestRegister_JoinsUnderAnAuthURLPrefix(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtSession)
	base := fake.URL.JoinPath("auth", "v1")

	doRegister(t, base, nil, registerBody(regEmail, regPassword))
	doVerify(t, base, siteURL(t), nil, verifyQuery)

	var got []string
	for _, c := range fake.Calls() {
		got = append(got, c.Method+" "+c.Path)
	}
	if want := []string{"POST /auth/v1/signup", "POST /auth/v1/verify", "PUT /auth/v1/user", "POST /auth/v1/logout"}; !slices.Equal(got, want) {
		t.Errorf("GoTrue saw %v, want %v", got, want)
	}
}

func TestVerify_Success303ToSite(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtSession)

	rec := doVerify(t, fake.URL, siteURL(t), nil, verifyQuery)

	if rec.Code != http.StatusSeeOther {
		t.Fatalf("status = %d, want 303: %s", rec.Code, rec.Body.String())
	}
	if loc := rec.Header().Get("Location"); loc != siteURLValue+"/?verified=1" {
		t.Errorf("Location = %q, want %q", loc, siteURLValue+"/?verified=1")
	}
	calls := fake.Calls()
	if len(calls) == 0 || calls[0].Method != http.MethodPost || calls[0].Path != "/verify" {
		t.Fatalf("GoTrue saw %+v, want POST /verify first", calls)
	}
	var sent map[string]any
	if err := json.Unmarshal(calls[0].Body, &sent); err != nil {
		t.Fatalf("verify body %q is not JSON: %v", calls[0].Body, err)
	}
	if want := map[string]any{"type": "signup", "token_hash": verifyToken}; !maps.Equal(sent, want) {
		t.Errorf("verify body = %v, want exactly %v", sent, want)
	}
}

func TestVerify_Failure303(t *testing.T) {
	const good = verifyQuery
	for _, c := range []struct {
		name      string
		status    int // GoTrue's; 0 = unreachable
		body      string
		query     string
		wantCalls int
	}{
		{"403 otp_expired", http.StatusForbidden, gtOTPExpired, good, 1},
		{"404", http.StatusNotFound, `{"code":404,"error_code":"not_found","msg":"Not found"}`, good, 1},
		{"500", http.StatusInternalServerError, gtInternal, good, 1},
		{"unreachable", 0, "", good, 0},
		{"missing token", http.StatusOK, gtSession, "type=signup", 0},
		{"empty token", http.StatusOK, gtSession, "token=&type=signup", 0},
		{"type=recovery", http.StatusOK, gtSession, "token=" + verifyToken + "&type=recovery", 0},
		{"missing type", http.StatusOK, gtSession, "token=" + verifyToken, 0},
	} {
		for _, withState := range []bool{false, true} {
			t.Run(fmt.Sprintf("%s, state %t", c.name, withState), func(t *testing.T) {
				authURL := closedURL(t)
				var fake *fakeGoTrue
				if c.status != 0 {
					fake = newFakeGoTrue(t, c.status, c.body)
					authURL = fake.URL
				}
				query := c.query
				if withState {
					query += "&state=" + vhState
				}

				rec := doVerify(t, authURL, siteURL(t), nil, query)

				if rec.Code != http.StatusSeeOther {
					t.Fatalf("status = %d, want 303: %s", rec.Code, rec.Body.String())
				}
				if loc := rec.Header().Get("Location"); loc != siteURLValue+"/?verify=failed" {
					t.Errorf("Location = %q, want %q", loc, siteURLValue+"/?verify=failed")
				}
				if fake != nil && len(fake.Calls()) != c.wantCalls {
					t.Errorf("GoTrue saw %d calls, want %d", len(fake.Calls()), c.wantCalls)
				}
			})
		}
	}
	// Control: a good click confirms, so the failed Location above is not what every click answers.
	rec := doVerify(t, newFakeGoTrue(t, http.StatusOK, gtSession).URL, siteURL(t), nil, good+"&state="+vhState)
	if loc := rec.Header().Get("Location"); rec.Code != http.StatusSeeOther || loc != siteURLValue+"/?verified=1" {
		t.Errorf("control: a good click = %d Location %q, want 303 %s/?verified=1", rec.Code, loc, siteURLValue)
	}
}

// No open redirect: the target is AUTH_SITE_URL, never a query value.
func TestVerify_IgnoresRedirectTo(t *testing.T) {
	const evil = "https://evil.example/steal"
	for _, c := range []struct {
		name, body, want string
		status           int
	}{
		{"verified", gtSession, siteURLValue + "/?verified=1", http.StatusOK},
		{"failed", gtOTPExpired, siteURLValue + "/?verify=failed", http.StatusForbidden},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, c.status, c.body)

			rec := doVerify(t, fake.URL, siteURL(t), nil,
				verifyQuery+"&redirect_to="+url.QueryEscape(evil))

			if rec.Code != http.StatusSeeOther {
				t.Fatalf("status = %d, want 303", rec.Code)
			}
			loc := rec.Header().Get("Location")
			if loc != c.want {
				t.Errorf("Location = %q, want %q", loc, c.want)
			}
			if strings.Contains(loc, "evil.example") {
				t.Errorf("Location follows redirect_to: %q", loc)
			}
		})
	}
}

func TestVerify_NoTokenInLocationOrLogs(t *testing.T) {
	secrets := []string{verifyToken, sessionAT, sessionRT, vhState}
	for _, c := range []struct {
		name, body, want string
		status           int
		state            string
		wantLog          int // a failure logs the upstream status
	}{
		{"verified with a session body", gtSession, siteURLValue + "/?verified=1", http.StatusOK, "", 0},
		{"verified with a state", gtSession, siteURLValue + "/?verified=1", http.StatusOK, vhState, 0},
		{"failed", gtOTPExpired, siteURLValue + "/?verify=failed", http.StatusForbidden, "", http.StatusForbidden},
		{"failed with a state", gtOTPExpired, siteURLValue + "/?verify=failed", http.StatusForbidden, vhState, http.StatusForbidden},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, c.status, c.body)
			log, buf := captureLog()
			query := verifyQuery
			if c.state != "" {
				query += "&state=" + c.state
			}

			rec := doVerify(t, fake.URL, siteURL(t), log, query)

			if rec.Code != http.StatusSeeOther {
				t.Fatalf("status = %d, want 303", rec.Code)
			}
			loc := rec.Header().Get("Location")
			all := secrets
			if loc != c.want {
				t.Errorf("Location = %q, want %q", loc, c.want)
			}
			if c.wantLog != 0 && !logHasValue(buf, c.wantLog) {
				t.Errorf("no log attribute carries the upstream status %d: %q", c.wantLog, buf.String())
			}
			for _, s := range all {
				if strings.Contains(buf.String(), s) {
					t.Errorf("log carries %q: %s", s, buf.String())
				}
				if strings.Contains(rec.Body.String(), s) {
					t.Errorf("response body carries %q", s)
				}
			}
			// The success Location carries nothing secret.
			for _, s := range secrets {
				if strings.Contains(loc, s) {
					t.Errorf("Location carries %q", s)
				}
			}
		})
	}
}

// RegisterHandler takes no site URL; the register half of AUTH_SITE_URL unset is
// pinned at the seam, TestRegistrationHandlers_NotConfigured503 in cmd/gateway.
func TestRegistration_NotConfigured503(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtSession)

	rec := doVerify(t, fake.URL, nil, nil, "token="+verifyToken+"&type=signup")

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("verify status = %d, want 503: %s", rec.Code, rec.Body.String())
	}
	if got := errorBody(t, rec); got != "registration is not configured" {
		t.Errorf("verify error = %q, want %q", got, "registration is not configured")
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

const freeMailRefusal = "a business email address is required; personal email providers are not accepted"

// requireFreeMailRefused requires the free-mail 400 and that GoTrue was never called.
func requireFreeMailRefused(t *testing.T, fake *fakeGoTrue, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if got := errorBody(t, rec); got != freeMailRefusal {
		t.Errorf("error = %q, want %q", got, freeMailRefusal)
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

func TestRegister_FreeMailRefused400NoUpstreamCall(t *testing.T) {
	for _, c := range []struct{ name, email string }{
		{"gmail", "user@gmail.com"},
		{"upper", "USER@GMAIL.COM"},
		{"whitespace", " user@gmail.com "},
		{"plus_tag", "user+tag@gmail.com"},
		{"subdomain", "user@mail.gmail.com"},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			requireFreeMailRefused(t, fake, doRegister(t, fake.URL, nil, registerBody(c.email, regPassword)))
		})
	}
}

func TestRegister_EveryListedDomainRefused(t *testing.T) {
	requireRecordedMinimum(t)
	for _, d := range freeMailDomains {
		t.Run(d, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			requireFreeMailRefused(t, fake, doRegister(t, fake.URL, nil, registerBody("reg@"+d, regPassword)))
		})
	}
}

// A lookalike domain is not free mail, and the address is forwarded unnormalised.
func TestRegister_BusinessAndLookalikeDomainsReachGoTrue(t *testing.T) {
	// Mixed case: a lower-case input cannot tell forwarded from normalised.
	for _, email := range []string{"user@corp.example", "user@gmai1.com", "user@evilgmail.com", "User@Corp.Example"} {
		t.Run(email, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

			requirePending202(t, doRegister(t, fake.URL, nil, registerBody(email, regPassword)))

			calls := fake.Calls()
			if len(calls) != 1 || calls[0].Path != "/signup" {
				t.Fatalf("GoTrue saw %+v, want exactly one /signup call", calls)
			}
			var sent struct{ Email string }
			if err := json.Unmarshal(calls[0].Body, &sent); err != nil {
				t.Fatalf("signup body %q is not JSON: %v", calls[0].Body, err)
			}
			if sent.Email != email {
				t.Errorf("forwarded email = %q, want %q byte for byte", sent.Email, email)
			}
		})
	}
}

// An empty email is reported before a free-mail domain.
func TestRegister_EmptyFieldCheckPrecedesFreeMail(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBody("", regPassword))

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if got := errorBody(t, rec); got != "email is required" {
		t.Errorf("error = %q, want %q", got, "email is required")
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

func registerBodyWithAnswers(email string, answers map[string]any) string {
	m := map[string]any{"email": email, "password": regPassword}
	maps.Copy(m, answers)
	b, _ := json.Marshal(m)
	return string(b)
}

// wantData is the signup data for the answers reg: as typed, plus the neutralised mail_names (JSON-decoded).
func wantData(reg map[string]any) map[string]any {
	ws, _ := reg["workspace_name"].(string)
	dn, _ := reg["display_name"].(string)
	return map[string]any{"registration": reg, accountmail.MailNamesMetadataKey: map[string]any{
		"workspace_name": accountmail.MailName(ws), "display_name": accountmail.MailName(dn)}}
}

// signupData decodes the single recorded /signup body and returns its "data" value (nil when absent).
func signupData(t *testing.T, fake *fakeGoTrue) any {
	t.Helper()
	calls := fake.Calls()
	if len(calls) != 1 || calls[0].Path != "/signup" {
		t.Fatalf("GoTrue saw %+v, want exactly one /signup call", calls)
	}
	var sent map[string]any
	if err := json.Unmarshal(calls[0].Body, &sent); err != nil {
		t.Fatalf("signup body %q is not JSON: %v", calls[0].Body, err)
	}
	return sent["data"]
}

func TestRegister_AnswersReachGoTrueAsRegistrationData(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail,
		map[string]any{"workspace_name": "  Acme Ltd ", "display_name": " Ada ", "kind": "firm"}))

	requirePending202(t, rec)
	want := wantData(map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm"})
	if got := signupData(t, fake); !reflect.DeepEqual(got, want) {
		t.Errorf("signup data = %v, want %v", got, want)
	}
}

func TestRegister_AnswersWithoutKindOmitKind(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail,
		map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada"}))

	requirePending202(t, rec)
	want := wantData(map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada"})
	if got := signupData(t, fake); !reflect.DeepEqual(got, want) {
		t.Errorf("signup data = %v, want %v (no kind key)", got, want)
	}
}

func TestRegister_BadAnswersAre400WithoutGoTrue(t *testing.T) {
	const (
		wsMsg   = "workspace_name must be 1 to 200 characters"
		dnMsg   = "display_name must be 1 to 200 characters"
		wsNul   = "workspace_name must not contain a NUL byte"
		kindMsg = `kind must be "firm" or "in_house"`
	)
	for _, c := range []struct {
		name    string
		answers map[string]any
		want    string
	}{
		{"only workspace_name", map[string]any{"workspace_name": "Acme"}, dnMsg},
		{"only display_name", map[string]any{"display_name": "Ada"}, wsMsg},
		{"only kind", map[string]any{"kind": "firm"}, wsMsg},
		{"blank display_name", map[string]any{"workspace_name": "Acme", "display_name": "   "}, dnMsg},
		{"blank workspace_name", map[string]any{"workspace_name": "\t ", "display_name": "Ada"}, wsMsg},
		{"201-rune workspace_name", map[string]any{"workspace_name": strings.Repeat("a", 201), "display_name": "Ada"}, wsMsg},
		{"NUL in workspace_name", map[string]any{"workspace_name": "Ac\u0000me", "display_name": "Ada"}, wsNul},
		{"NUL in display_name", map[string]any{"workspace_name": "Acme", "display_name": "A\u0000da"}, "display_name must not contain a NUL byte"},
		{"kind bogus", map[string]any{"workspace_name": "Acme", "display_name": "Ada", "kind": "bogus"}, kindMsg},
		{"kind empty", map[string]any{"workspace_name": "Acme", "display_name": "Ada", "kind": ""}, kindMsg},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

			rec, elapsed := serveFloor(t, fake.URL, 3*time.Second, nil, registerBodyWithAnswers(regEmail, c.answers))

			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
			}
			if got := errorBody(t, rec); got != c.want {
				t.Errorf("error = %q, want %q", got, c.want)
			}
			if n := len(fake.Calls()); n != 0 {
				t.Errorf("GoTrue saw %d calls, want 0", n)
			}
			if elapsed >= time.Second {
				t.Errorf("answered after %v, want a validation 400 without the minimum wait", elapsed)
			}
		})
	}
}

// Rune count, not byte count: 200 three-byte runes are 600 bytes.
func TestRegister_AnswerAt200RunesIsAccepted(t *testing.T) {
	name := strings.Repeat("é", 200)
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail,
		map[string]any{"workspace_name": name, "display_name": name, "kind": "in_house"}))

	requirePending202(t, rec)
	want := wantData(map[string]any{"workspace_name": name, "display_name": name, "kind": "in_house"})
	if got := signupData(t, fake); !reflect.DeepEqual(got, want) {
		t.Errorf("signup data = %v, want the 200-rune names forwarded intact", got)
	}
}

// The free-mail check precedes the answer checks, so an invalid answer cannot mask it.
func TestRegister_FreeMailWithAnswersIsTheFreeMail400(t *testing.T) {
	for _, c := range []struct {
		name    string
		answers map[string]any
	}{
		{"valid answers", map[string]any{"workspace_name": "Acme", "display_name": "Ada", "kind": "firm"}},
		{"invalid answers", map[string]any{"workspace_name": "", "display_name": "Ada", "kind": "bogus"}},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			requireFreeMailRefused(t, fake, doRegister(t, fake.URL, nil, registerBodyWithAnswers("x@gmail.com", c.answers)))
		})
	}
}

const marketingText = "I agree to receive product news from ASComply."

func doRegisterWithSignupBody(t *testing.T, fake *fakeGoTrue, fields map[string]any) map[string]any {
	t.Helper()
	requirePending202(t, doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail, fields)))
	calls := fake.Calls()
	if len(calls) != 1 || calls[0].Path != "/signup" {
		t.Fatalf("GoTrue saw %+v, want exactly one /signup call", calls)
	}
	var sent map[string]any
	if err := json.Unmarshal(calls[0].Body, &sent); err != nil {
		t.Fatalf("signup body %q is not JSON: %v", calls[0].Body, err)
	}
	return sent
}

func TestRegister_MarketingConsentStoredInMetadata(t *testing.T) {
	local := time.Local
	time.Local = time.FixedZone("UTC+3", 3*3600)
	t.Cleanup(func() { time.Local = local })
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	before := time.Now().Add(-time.Second)

	sent := doRegisterWithSignupBody(t, fake, map[string]any{
		"workspace_name": "Acme Ltd", "display_name": "Ada", "marketing_consent_text": marketingText,
	})

	after := time.Now().Add(time.Second)
	data, _ := sent["data"].(map[string]any)
	if got, want := slices.Sorted(maps.Keys(data)), []string{"mail_names", "marketing_consent", "registration"}; !slices.Equal(got, want) {
		t.Fatalf("signup data keys = %v, want %v: %v", got, want, sent["data"])
	}
	consent, _ := data["marketing_consent"].(map[string]any)
	if got, want := slices.Sorted(maps.Keys(consent)), []string{"at", "text"}; !slices.Equal(got, want) {
		t.Fatalf("marketing_consent keys = %v, want %v", got, want)
	}
	if consent["text"] != marketingText {
		t.Errorf("marketing_consent.text = %v, want %q", consent["text"], marketingText)
	}
	raw, _ := consent["at"].(string)
	at, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		t.Fatalf("marketing_consent.at = %q is not RFC 3339: %v", raw, err)
	}
	if !strings.HasSuffix(raw, "Z") {
		t.Errorf("marketing_consent.at = %q, want UTC", raw)
	}
	if at.Before(before.Truncate(time.Second)) || at.After(after) {
		t.Errorf("marketing_consent.at = %v, want the server's time between %v and %v", at, before, after)
	}
}

// The landing's shown sentence is read from its source: a change on either side that the handler would refuse fails here.
func TestRegister_AcceptsTheLandingMarketingSentence(t *testing.T) {
	src, err := os.ReadFile("../../frontend/landing/src/components/MarketingConsent.tsx")
	if err != nil {
		t.Fatalf("read the landing component: %v", err)
	}
	m := regexp.MustCompile(`(?m)^export const MARKETING_CONSENT_TEXT = '([^'\\\n]+)'`).FindSubmatch(src)
	if m == nil {
		t.Fatal("MarketingConsent.tsx: no exported MARKETING_CONSENT_TEXT single-quoted literal without escapes")
	}
	sentence := string(m[1])
	if len(sentence) < 40 {
		t.Fatalf("sentence %q is too short to be the real copy", sentence)
	}
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	sent := doRegisterWithSignupBody(t, fake, map[string]any{
		"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm", "marketing_consent_text": sentence,
	})

	data, _ := sent["data"].(map[string]any)
	consent, _ := data["marketing_consent"].(map[string]any)
	if consent["text"] != sentence {
		t.Errorf("marketing_consent.text = %v, want the landing sentence %q", consent["text"], sentence)
	}
}

func TestRegister_NoMarketingConsentLeavesDataUnchanged(t *testing.T) {
	t.Run("answers only", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

		sent := doRegisterWithSignupBody(t, fake, map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm"})

		want := wantData(map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm"})
		if !reflect.DeepEqual(sent["data"], want) {
			t.Errorf("signup data = %v, want %v", sent["data"], want)
		}
	})
	t.Run("no answers", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

		sent := doRegisterWithSignupBody(t, fake, nil)

		if _, has := sent["data"]; has {
			t.Errorf("signup body carries data %v, want none", sent["data"])
		}
	})
	t.Run("text null is the same as absent", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

		sent := doRegisterWithSignupBody(t, fake, map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm", "marketing_consent_text": nil})

		want := wantData(map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm"})
		if !reflect.DeepEqual(sent["data"], want) {
			t.Errorf("signup data = %v, want %v", sent["data"], want)
		}
	})
	t.Run("control: a text adds marketing_consent to the same data", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

		sent := doRegisterWithSignupBody(t, fake, map[string]any{
			"workspace_name": "Acme Ltd", "display_name": "Ada", "kind": "firm", "marketing_consent_text": marketingText,
		})

		data, _ := sent["data"].(map[string]any)
		if _, has := data["marketing_consent"]; !has {
			t.Errorf("signup data = %v, want marketing_consent beside registration", sent["data"])
		}
	})
}

func TestRegister_MarketingConsentWithoutAnswers(t *testing.T) {
	// Stored as sent: the text is the sentence the person was shown.
	const text = "  I agree \u2014 yes\n"
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	sent := doRegisterWithSignupBody(t, fake, map[string]any{"marketing_consent_text": text})

	data, _ := sent["data"].(map[string]any)
	if got, want := slices.Sorted(maps.Keys(data)), []string{"marketing_consent"}; !slices.Equal(got, want) {
		t.Fatalf("signup data keys = %v, want %v", got, want)
	}
	if consent, _ := data["marketing_consent"].(map[string]any); consent["text"] != text {
		t.Errorf("marketing_consent.text = %q, want %q unchanged", consent["text"], text)
	}
}

func TestRegister_InvalidMarketingTextIs400(t *testing.T) {
	const msg = "marketing_consent_text must be 1 to 500 characters"
	valid := map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada"}

	t.Run("control: 500 runes is accepted", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
		text := strings.Repeat("é", 500)

		sent := doRegisterWithSignupBody(t, fake, map[string]any{
			"workspace_name": "Acme Ltd", "display_name": "Ada", "marketing_consent_text": text,
		})

		data, _ := sent["data"].(map[string]any)
		if consent, _ := data["marketing_consent"].(map[string]any); consent["text"] != text {
			t.Errorf("marketing_consent = %v, want the 500-rune text stored intact", data["marketing_consent"])
		}
	})

	t.Run("control: one rune is accepted", func(t *testing.T) {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

		sent := doRegisterWithSignupBody(t, fake, map[string]any{"workspace_name": "Acme Ltd", "display_name": "Ada", "marketing_consent_text": "x"})

		data, _ := sent["data"].(map[string]any)
		if consent, _ := data["marketing_consent"].(map[string]any); consent["text"] != "x" {
			t.Errorf("marketing_consent = %v, want the one-rune text", data["marketing_consent"])
		}
	})

	for _, c := range []struct {
		name    string
		text    any
		wantMsg string // empty: any 400
	}{
		{"empty", "", msg},
		{"spaces only", "   ", msg},
		{"tab only", "\t", msg},
		{"newline only", "\n", msg},
		{"mixed whitespace only", " \t\n ", msg},
		{"501 runes", strings.Repeat("é", 501), msg},
		{"NUL", "I agree\u0000", ""},
		{"a number", 5, ""},
		{"a bool", true, ""},
		{"an array", []string{"I agree"}, ""},
		{"an object", map[string]string{"text": "I agree"}, ""},
		{"NUL alone", "\u0000", ""},
		{"NUL inside valid text", "I \u0000agree", ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			fields := map[string]any{"marketing_consent_text": c.text}
			maps.Copy(fields, valid)

			rec, elapsed := serveFloor(t, fake.URL, 3*time.Second, nil, registerBodyWithAnswers(regEmail, fields))

			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
			}
			if got := errorBody(t, rec); c.wantMsg != "" && got != c.wantMsg {
				t.Errorf("error = %q, want %q", got, c.wantMsg)
			}
			if n := len(fake.Calls()); n != 0 {
				t.Errorf("GoTrue saw %d calls, want 0", n)
			}
			if elapsed >= time.Second {
				t.Errorf("answered after %v, want a validation 400 without the minimum wait", elapsed)
			}
		})
	}
}

// serveRegisterFrom posts body and times ServeHTTP.
func serveRegisterFrom(ctx context.Context, h http.Handler, body string) (*httptest.ResponseRecorder, time.Duration) {
	req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(body)).WithContext(ctx)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	start := time.Now()
	h.ServeHTTP(rec, req)
	return rec, time.Since(start)
}

// An invited address answers what a GoTrue 200 answers, byte for byte, and creates nothing.
func TestRegister_InvitedAddressCreatesNothing(t *testing.T) {
	control := registerWith(t, newFakeGoTrue(t, http.StatusOK, gtNewUser).URL, probing(uninvited), registerBody(regEmail, regPassword))
	requirePending202(t, control)

	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	p := probing(invited)
	rec := registerWith(t, fake.URL, p, registerBody(regEmail, regPassword))

	if asked := p.calls(); len(asked) != 1 || !strings.EqualFold(asked[0], regEmail) {
		t.Fatalf("lookup asked about %v, want exactly [%s]", asked, regEmail)
	}
	requirePending202(t, rec)
	requireSameAnswer(t, "invited address", rec, control)
	if len(control.Header()) == 0 {
		t.Fatal("the control answered with no headers, so the header comparison proves nothing")
	}
	if !maps.EqualFunc(rec.Header(), control.Header(), slices.Equal) {
		t.Errorf("invited headers %v differ from the control's %v", rec.Header(), control.Header())
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0: %+v", n, fake.Calls())
	}
}

// The control: an address with no invite still signs up, and the lookup was asked.
func TestRegister_UninvitedAddressStillSignsUp(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	p := probing(uninvited)

	rec := registerWith(t, fake.URL, p, registerBody(regEmail, regPassword))

	if n := len(p.calls()); n != 1 {
		t.Fatalf("lookup asked %d times, want 1", n)
	}
	requirePending202(t, rec)
	calls := fake.Calls()
	if len(calls) != 1 || calls[0].Path != "/signup" {
		t.Fatalf("GoTrue saw %+v, want exactly one /signup call", calls)
	}
	var sent map[string]any
	err := json.Unmarshal(calls[0].Body, &sent)
	pw, _ := sent["password"].(string)
	if err != nil || len(sent) != 2 || sent["email"] != regEmail || !randomPasswordShape.MatchString(pw) {
		t.Errorf("signup body = %s (decode err %v), want exactly the email and a random password", calls[0].Body, err)
	}
}

// Every 400 answers before the lookup; the last request proves the lookup is wired.
func TestRegister_LookupRunsAfterTheBadRequestChecks(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	p := probing(uninvited)
	for _, c := range []struct{ name, body, want string }{
		{"not JSON", `not json`, "invalid request body"},
		{"body over the 4 KiB cap", registerBody(regEmail, strings.Repeat("p", 5<<10)), "invalid request body"},
		{"empty object", `{}`, "email is required"},
		{"no email", `{"password":"x"}`, "email is required"},
		{"free-mail address", registerBody("x@gmail.com", regPassword), "a business email address is required; personal email providers are not accepted"},
		{"empty workspace name", registerBodyWithAnswers(regEmail, map[string]any{"workspace_name": "", "display_name": "Ada"}), "workspace_name must be 1 to 200 characters"},
		{"501-character consent", registerBodyWithAnswers(regEmail, map[string]any{"marketing_consent_text": strings.Repeat("a", 501)}), "marketing_consent_text must be 1 to 500 characters"},
	} {
		t.Run(c.name, func(t *testing.T) {
			rec := registerWith(t, fake.URL, p, c.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
			}
			if got := errorBody(t, rec); got != c.want {
				t.Errorf("error = %q, want %q", got, c.want)
			}
		})
	}
	if asked := p.calls(); len(asked) != 0 {
		t.Fatalf("lookup asked %v for 400 requests, want no call", asked)
	}

	requirePending202(t, registerWith(t, fake.URL, p, registerBody(regEmail, regPassword)))
	if n := len(p.calls()); n != 1 {
		t.Errorf("lookup asked %d times for the valid request, want 1", n)
	}
}

// A failed lookup refuses before GoTrue.
func TestRegister_LookupFailureIsUnavailableWithoutGoTrue(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	p := probing(lookupErr)
	h := RegisterHandler(fake.URL, testClient(), 0, slog.New(slog.DiscardHandler), p.lookup, nil, false, nil)

	rec, _ := serveRegisterFrom(t.Context(), h, registerBody(regEmail, regPassword))

	if len(p.calls()) != 1 {
		t.Fatalf("lookup asked %d times, want 1", len(p.calls()))
	}
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("status = %d, want 502: %s", rec.Code, rec.Body.String())
	}
	if got := errorBody(t, rec); got != "registration is unavailable" {
		t.Errorf("error = %q, want %q", got, "registration is unavailable")
	}
	if n := len(fake.Calls()); n != 0 {
		t.Fatalf("GoTrue saw %d calls after a failed lookup, want 0", n)
	}
}

func TestRegister_NilPendingLookupIsNotConfigured(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(registerBody(regEmail, regPassword)))
	req.Header.Set("Content-Type", "application/json")

	RegisterHandler(fake.URL, testClient(), 0, slog.New(slog.DiscardHandler), nil, nil, false, nil).ServeHTTP(rec, req)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503: %s", rec.Code, rec.Body.String())
	}
	if got := errorBody(t, rec); got != "registration is not configured" {
		t.Errorf("error = %q, want %q", got, "registration is not configured")
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

// Neither the address nor the password reaches a log line on the invited or the failed-lookup path.
func TestRegister_InvitedPathLogsCarryNoAddress(t *testing.T) {
	for _, c := range []struct {
		name   string
		answer pendingAnswer
		status int
		warn   bool
	}{
		{"invited", invited, http.StatusAccepted, false},
		{"lookup failed", lookupErr, http.StatusBadGateway, true},
	} {
		t.Run(c.name, func(t *testing.T) {
			log, buf := captureLog()
			p := probing(c.answer)
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(registerBody(regEmail, regPassword)))
			req.Header.Set("Content-Type", "application/json")

			RegisterHandler(newFakeGoTrue(t, http.StatusOK, gtNewUser).URL, testClient(), 10*time.Millisecond, log, p.lookup, nil, false, nil).ServeHTTP(rec, req)

			if n := len(p.calls()); n != 1 {
				t.Fatalf("lookup asked %d times, want 1", n)
			}
			if rec.Code != c.status {
				t.Fatalf("status = %d, want %d: %s", rec.Code, c.status, rec.Body.String())
			}
			if buf.Len() == 0 {
				t.Fatal("the path logged nothing, so the secret check proves nothing")
			}
			if c.warn && warnCount(t, buf) == 0 {
				t.Errorf("a failed lookup logged no WARN: %s", buf.String())
			}
			for _, secret := range []string{regEmail, "corp.example", regPassword} {
				if strings.Contains(buf.String(), secret) {
					t.Errorf("log holds %q: %s", secret, buf.String())
				}
			}
		})
	}
}

// Tenancy folds case and trims the address; the gateway must hand it the address as sent.
func TestRegister_LookupGetsTheAddressAsSubmitted(t *testing.T) {
	const invitedAddress = "pat@corp.example"
	for _, sent := range []string{"Pat@Corp.Example", "PAT@CORP.EXAMPLE", "  pat@corp.example ", "\tPat@corp.example\n"} {
		fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
		p := probing(invited)

		rec := registerWith(t, fake.URL, p, registerBody(sent, regPassword))

		asked := p.calls()
		if len(asked) != 1 {
			t.Fatalf("%q: lookup asked %d times, want 1", sent, len(asked))
		}
		if got := strings.ToLower(strings.TrimSpace(asked[0])); got != invitedAddress {
			t.Errorf("%q: lookup got %q, which folds to %q, want %q", sent, asked[0], got, invitedAddress)
		}
		requirePending202(t, rec)
		if n := len(fake.Calls()); n != 0 {
			t.Errorf("%q: GoTrue saw %d calls, want 0", sent, n)
		}
	}
}

// Through the real HTTP lookup, every tenancy answer that is not a clean yes or no refuses the sign-up:
// 502, no GoTrue call, and no address, token or host in the log.
func TestRegister_UnusableTenancyAnswerRefusesSignUp(t *testing.T) {
	old := invitationPreviewTimeout
	invitationPreviewTimeout = 150 * time.Millisecond
	t.Cleanup(func() { invitationPreviewTimeout = old })
	elsewhere := newTenancyStub(t, http.StatusOK, `{"pending":false}`)
	reply := func(status int, body string, header ...string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			for i := 0; i+1 < len(header); i += 2 {
				w.Header().Set(header[i], header[i+1])
			}
			w.WriteHeader(status)
			_, _ = io.WriteString(w, body)
		}
	}
	hang := func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body) // the server notices a gone client only after the body is read
		<-r.Context().Done()
	}
	cases := []struct {
		name    string
		handler http.HandlerFunc
	}{
		{"404 from a tenancy without the route", reply(http.StatusNotFound, "404 page not found")},
		{"401", reply(http.StatusUnauthorized, `{"error":"unauthorized"}`)},
		{"403", reply(http.StatusForbidden, `{"error":"forbidden"}`)},
		{"500", reply(http.StatusInternalServerError, `{"error":"boom"}`)},
		{"502", reply(http.StatusBadGateway, ``)},
		{"204", reply(http.StatusNoContent, ``)},
		{"302 to a tenancy that would say no", reply(http.StatusFound, ``, "Location", elsewhere.URL.String()+"/x")},
		{"200 unreadable", reply(http.StatusOK, `<html>`)},
		{"200 truncated", reply(http.StatusOK, `{"pending":tr`)},
		{"200 with a non-boolean verdict", reply(http.StatusOK, `{"pending":"no"}`)},
		{"no answer before the deadline", hang},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			srv := httptest.NewServer(c.handler)
			t.Cleanup(srv.Close)
			tenancyURL, _ := url.Parse(srv.URL)
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			log, buf := captureLog()
			broken := RegisterHandler(fake.URL, testClient(), 0, log, NewHTTPPendingInviteLookup(tenancyURL, &http.Client{}, inviteGatewayToken), nil, false, nil)

			rec, _ := serveRegisterFrom(t.Context(), broken, registerBody(regEmail, regPassword))

			if rec.Code != http.StatusBadGateway {
				t.Fatalf("status = %d, want 502: %s", rec.Code, rec.Body.String())
			}
			if got := errorBody(t, rec); got != "registration is unavailable" {
				t.Errorf("error = %q, want %q", got, "registration is unavailable")
			}
			if n := len(fake.Calls()); n != 0 {
				t.Errorf("GoTrue saw %d calls, want 0", n)
			}
			if n := elsewhere.count(); n != 0 {
				t.Errorf("the redirect target saw %d requests, want 0", n)
			}
			if buf.Len() == 0 || warnCount(t, buf) != 1 {
				t.Fatalf("want exactly one WARN, so the secret check has a line to read: %s", buf.String())
			}
			for _, secret := range []string{regEmail, "corp.example", regPassword, inviteGatewayToken, tenancyURL.Host, tenancyURL.Hostname()} {
				if strings.Contains(buf.String(), secret) {
					t.Errorf("log holds %q: %s", secret, buf.String())
				}
			}
		})
	}
}

// recordingTokens answers each address from fn, and records the address and the context deadline of every call.
type recordingTokens struct {
	mu        sync.Mutex
	asked     []string
	deadlines []time.Duration
	fn        func(ctx context.Context, email string) (string, error)
}

func (r *recordingTokens) lookup(ctx context.Context, email string) (string, error) {
	r.mu.Lock()
	r.asked = append(r.asked, email)
	if d, ok := ctx.Deadline(); ok {
		r.deadlines = append(r.deadlines, time.Until(d))
	} else {
		r.deadlines = append(r.deadlines, -1)
	}
	r.mu.Unlock()
	return r.fn(ctx, email)
}

func fixedToken(tok string) *recordingTokens {
	return &recordingTokens{fn: func(context.Context, string) (string, error) { return tok, nil }}
}

func (r *recordingTokens) calls() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.asked)
}

// registerWithTokens serves one register request through a handler whose token source is tokens.
func registerWithTokens(t *testing.T, authURL *url.URL, floor time.Duration, log *slog.Logger, pending PendingInviteLookup, tokens func(context.Context, string) (string, error), body string) (*httptest.ResponseRecorder, time.Duration) {
	t.Helper()
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	return serveRegisterFrom(t.Context(), RegisterHandler(authURL, testClient(), floor, log, pending, tokens, false, nil), body)
}

func TestRegister_SignupCarriesTheUnsubscribeToken(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	tok := fixedToken("tok-1")

	rec, _ := registerWithTokens(t, fake.URL, 0, nil, noPendingInvite, tok.lookup, registerBodyWithAnswers(regEmail, map[string]any{
		"workspace_name": "Acme Ltd", "display_name": "Ada", "marketing_consent_text": marketingText,
	}))

	requirePending202(t, rec)
	data, _ := signupData(t, fake).(map[string]any)
	if got, want := slices.Sorted(maps.Keys(data)), []string{accountmail.MailNamesMetadataKey, "marketing_consent", "registration", accountmail.UnsubscribeMetadataKey}; !slices.Equal(got, want) {
		t.Fatalf("signup data keys = %v, want %v", got, want)
	}
	if data[accountmail.UnsubscribeMetadataKey] != "tok-1" {
		t.Errorf("data.unsubscribe = %v, want tok-1", data[accountmail.UnsubscribeMetadataKey])
	}
	if reg, _ := data["registration"].(map[string]any); reg["workspace_name"] != "Acme Ltd" {
		t.Errorf("data.registration = %v, want the answers intact", data["registration"])
	}
	if consent, _ := data["marketing_consent"].(map[string]any); consent["text"] != marketingText {
		t.Errorf("data.marketing_consent = %v, want the consent intact", data["marketing_consent"])
	}
	if got := tok.calls(); !slices.Equal(got, []string{regEmail}) {
		t.Errorf("token asked for %v, want the registered address", got)
	}
}

func TestRegister_TheTokenCreatesDataWhenTheBodyHasNone(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec, _ := registerWithTokens(t, fake.URL, 0, nil, noPendingInvite, fixedToken("tok-1").lookup, registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	if got := signupData(t, fake); !reflect.DeepEqual(got, map[string]any{accountmail.UnsubscribeMetadataKey: "tok-1"}) {
		t.Errorf("signup data = %v, want only the unsubscribe token", got)
	}
}

func TestRegister_ATokenFailureStillSignsUp(t *testing.T) {
	for name, fn := range map[string]func(context.Context, string) (string, error){
		"error": func(context.Context, string) (string, error) { return "", errors.New("pool closed for " + regEmail) },
		"empty": func(context.Context, string) (string, error) { return "", nil },
	} {
		t.Run(name, func(t *testing.T) {
			fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
			log, buf := captureLog()

			rec, _ := registerWithTokens(t, fake.URL, 0, log, noPendingInvite, fn, registerBody(regEmail, regPassword))

			requirePending202(t, rec)
			if got := signupData(t, fake); got != nil {
				t.Errorf("signup data = %v, want none", got)
			}
			warns := warnRecords(buf, "registration: unsubscribe token unavailable, signing up without it")
			if len(warns) != 1 {
				t.Fatalf("token WARN lines = %d, want 1: %s", len(warns), buf.String())
			}
			if strings.Contains(buf.String(), regEmail) || strings.Contains(buf.String(), "corp.example") {
				t.Errorf("log holds the address: %s", buf.String())
			}
		})
	}
}

func TestRegister_NoPoolSignsUpWithoutAToken(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec, _ := registerWithTokens(t, fake.URL, 0, nil, noPendingInvite, nil, registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	if got := signupData(t, fake); got != nil {
		t.Errorf("signup data = %v, want none", got)
	}
}

func TestRegister_ASlowLookupGivesUpAndKeepsTheFloor(t *testing.T) {
	const floor = 50 * time.Millisecond
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	tok := &recordingTokens{fn: func(ctx context.Context, _ string) (string, error) {
		<-ctx.Done()
		return "", ctx.Err()
	}}

	rec, elapsed := registerWithTokens(t, fake.URL, floor, nil, noPendingInvite, tok.lookup, registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	if elapsed < floor {
		t.Errorf("answered after %v, want no earlier than the %v floor", elapsed, floor)
	}
	if len(tok.deadlines) != 1 || tok.deadlines[0] <= 0 || tok.deadlines[0] > time.Second {
		t.Errorf("lookup context deadlines = %v, want one deadline within 1s", tok.deadlines)
	}
	if got := signupData(t, fake); got != nil {
		t.Errorf("signup data = %v, want none", got)
	}
}

func TestRegister_A400OrAnInvitedAddressLooksUpNoToken(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	tok := fixedToken("tok-1")
	for name, c := range map[string]struct {
		body    string
		pending PendingInviteLookup
		status  int
	}{
		"free mail":     {registerBody("someone@gmail.com", regPassword), noPendingInvite, http.StatusBadRequest},
		"empty":         {`{"email":"","password":""}`, noPendingInvite, http.StatusBadRequest},
		"bad answers":   {registerBodyWithAnswers(regEmail, map[string]any{"workspace_name": "", "display_name": "Ada"}), noPendingInvite, http.StatusBadRequest},
		"blank consent": {registerBodyWithAnswers(regEmail, map[string]any{"marketing_consent_text": "  "}), noPendingInvite, http.StatusBadRequest},
		"pending invite": {registerBody(regEmail, regPassword), func(context.Context, string) (bool, error) { return true, nil },
			http.StatusAccepted},
	} {
		t.Run(name, func(t *testing.T) {
			rec, _ := registerWithTokens(t, fake.URL, 0, nil, c.pending, tok.lookup, c.body)
			if rec.Code != c.status {
				t.Errorf("status = %d, want %d: %s", rec.Code, c.status, rec.Body.String())
			}
		})
	}
	if got := tok.calls(); len(got) != 0 {
		t.Errorf("token asked for %v, want no lookup", got)
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

func TestRegister_ARepeatRegistrationAnswersTheSame(t *testing.T) {
	const floor = 50 * time.Millisecond
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	tok := fixedToken("tok")

	first, firstTook := registerWithTokens(t, fake.URL, floor, nil, noPendingInvite, tok.lookup, registerBody(regEmail, regPassword))
	second, secondTook := registerWithTokens(t, fake.URL, floor, nil, noPendingInvite, tok.lookup, registerBody(regEmail, regPassword))

	requirePending202(t, first)
	requirePending202(t, second)
	if first.Body.String() != second.Body.String() {
		t.Errorf("repeat = %q, want %q", second.Body.String(), first.Body.String())
	}
	if firstTook < floor || secondTook < floor {
		t.Errorf("answered after %v and %v, want both no earlier than %v", firstTook, secondTook, floor)
	}
	calls := fake.Calls()
	if len(calls) != 2 {
		t.Fatalf("GoTrue saw %d calls, want 2", len(calls))
	}
	for i, c := range calls {
		if !strings.Contains(string(c.Body), `"unsubscribe":"tok"`) {
			t.Errorf("signup %d body = %s, want the token", i, c.Body)
		}
	}
}

// GoTrue's per-address limiter answers before it looks at the account, so a new and a repeat address get one answer.
func TestRegister_AGoTrueAddressLimitAnswersTheSameForEveryAddress(t *testing.T) {
	t.Setenv("DEPLOY_ENV", "production")
	f := newGaGoTrue(t)
	f.routes["POST /signup"] = func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-User-Address") == gaWant {
			answer(http.StatusTooManyRequests, gtOverRequestRateLimit)(w, r)
			return
		}
		answer(http.StatusOK, gtNewUser)(w, r)
	}
	h := RegisterHandler(f.URL, testClient(), 0, nopLog(), func(context.Context, string) (bool, error) { return false, nil }, nil, false, nil)
	post := func(xff string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, gaRequest("/auth/register", "application/json", `{"email":"`+regEmail+`","password":"`+regPassword+`"}`, xff))
		return rec
	}

	// A caller GoTrue does not limit registers normally, so the limit below is the address's.
	if rec := post("198.51.100.9, 203.0.113.50, 130.211.0.1"); rec.Code != http.StatusAccepted {
		t.Fatalf("unlimited address: status %d, want 202: %s", rec.Code, rec.Body.String())
	}
	newAddr, repeatAddr := post(gaXFF), post(gaXFF)

	for name, rec := range map[string]*httptest.ResponseRecorder{"new address": newAddr, "repeat address": repeatAddr} {
		if rec.Code != http.StatusTooManyRequests || strings.TrimSpace(rec.Body.String()) != jsonError("too many requests") {
			t.Errorf("%s: status %d, body %q; want 429 %s", name, rec.Code, rec.Body.String(), jsonError("too many requests"))
		}
	}
	if newAddr.Body.String() != repeatAddr.Body.String() {
		t.Errorf("new body %q differs from repeat body %q", newAddr.Body.String(), repeatAddr.Body.String())
	}
}

// answerSettings makes GET /settings answer with h.
func (f *fakeGoTrue) answerSettings(h http.HandlerFunc) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.settings = h
}

// settingsGoTrue is a fake whose /signup answers like a new account and whose GET /settings answers h.
func settingsGoTrue(t *testing.T, h http.HandlerFunc) *fakeGoTrue {
	t.Helper()
	f := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	f.answerSettings(h)
	return f
}

const settingsUnreadableMsg = "registration: idp settings unreadable"

var randomPasswordShape = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

// registerHandler builds RegisterHandler with forward; pass forward to RegisterHandler's new parameter, never a constant.
func registerHandler(authURL *url.URL, client *http.Client, floor time.Duration, log *slog.Logger, forward bool) http.Handler {
	return RegisterHandler(authURL, client, floor, log, noPendingInvite, nil, forward, nil)
}

// signupPasswords is the password of each POST /signup the fake saw.
func signupPasswords(t *testing.T, f *fakeGoTrue) []string {
	t.Helper()
	var out []string
	for _, c := range f.Calls() {
		if c.Method != http.MethodPost || c.Path != "/signup" {
			continue
		}
		var sent struct {
			Password string `json:"password"`
		}
		if err := json.Unmarshal(c.Body, &sent); err != nil {
			t.Fatalf("signup body %q is not JSON: %v", c.Body, err)
		}
		out = append(out, sent.Password)
	}
	return out
}

// callNames is "METHOD /path" of each call, in order.
func callNames(f *fakeGoTrue) []string {
	var out []string
	for _, c := range f.Calls() {
		out = append(out, c.Method+" "+c.Path)
	}
	return out
}

func requireRandomPassword(t *testing.T, got, caller string) {
	t.Helper()
	if got == caller {
		t.Errorf("signup password equals the caller's")
	}
	if !randomPasswordShape.MatchString(got) {
		t.Errorf("signup password has length %d, want 43 base64url characters", len(got))
	}
}

func TestRegister_SignsUpWithARandomPasswordWhenTheIdPMails(t *testing.T) {
	fake := settingsGoTrue(t, answer(http.StatusOK, `{"mailer_autoconfirm":false}`))
	h := registerHandler(fake.URL, testClient(), 0, nopLog(), true)

	for range 2 {
		rec, _ := serveRegisterFrom(t.Context(), h, registerBody(regEmail, regPassword))
		requirePending202(t, rec)
	}

	got := signupPasswords(t, fake)
	if len(got) != 2 {
		t.Fatalf("GoTrue saw %d signups, want 2: %v", len(got), callNames(fake))
	}
	for _, pw := range got {
		requireRandomPassword(t, pw, regPassword)
	}
	if got[0] == got[1] {
		t.Error("two registers sent the same password")
	}
}

func TestRegister_SendsTheCallerPasswordWhenTheIdPAutoconfirms(t *testing.T) {
	fake := settingsGoTrue(t, answer(http.StatusOK, `{"mailer_autoconfirm":true}`))

	rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, nopLog(), true), registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	if got, want := callNames(fake), []string{"GET /settings", "POST /signup"}; !slices.Equal(got, want) {
		t.Fatalf("GoTrue calls = %v, want %v", got, want)
	}
	if got := signupPasswords(t, fake); !slices.Equal(got, []string{regPassword}) {
		t.Errorf("signup passwords = %d sent, want exactly the caller's", len(got))
	}
}

func TestRegister_AnUnreadableSettingsAnswerFailsClosed(t *testing.T) {
	noPassword := `{"email":"` + regEmail + `"}`
	rows := []struct {
		name     string
		settings http.HandlerFunc
		body     string
		warns    int
		upstream float64
	}{
		{"status 500 with autoconfirm true", answer(http.StatusInternalServerError, `{"mailer_autoconfirm":true}`), registerBody(regEmail, regPassword), 1, 500},
		{"transport error", dropped, registerBody(regEmail, regPassword), 1, 0},
		{"malformed JSON", answer(http.StatusOK, `{`), registerBody(regEmail, regPassword), 1, 200},
		{"field missing", answer(http.StatusOK, `{}`), registerBody(regEmail, regPassword), 1, 200},
		{"field is the string true", answer(http.StatusOK, `{"mailer_autoconfirm":"true"}`), registerBody(regEmail, regPassword), 1, 200},
		{"field is the number 1", answer(http.StatusOK, `{"mailer_autoconfirm":1}`), registerBody(regEmail, regPassword), 1, 200},
		{"field is null", answer(http.StatusOK, `{"mailer_autoconfirm":null}`), registerBody(regEmail, regPassword), 1, 200},
		{"status 302 with autoconfirm true", answer(http.StatusFound, `{"mailer_autoconfirm":true}`), registerBody(regEmail, regPassword), 1, 302},
		{"body over 16 KiB", answer(http.StatusOK, `{"mailer_autoconfirm":true,"pad":"`+strings.Repeat("a", 20<<10)+`"}`), registerBody(regEmail, regPassword), 1, 200},
		{"autoconfirm true with no caller password", answer(http.StatusOK, `{"mailer_autoconfirm":true}`), noPassword, 0, 0},
	}
	for _, c := range rows {
		t.Run(c.name, func(t *testing.T) {
			fake := settingsGoTrue(t, c.settings)
			log, buf := captureLog()

			rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, log, true), c.body)

			requirePending202(t, rec)
			got := signupPasswords(t, fake)
			if len(got) != 1 {
				t.Fatalf("GoTrue saw %d signups, want 1: %v", len(got), callNames(fake))
			}
			requireRandomPassword(t, got[0], regPassword)
			warns := recordsNamed(t, buf, settingsUnreadableMsg)
			if len(warns) != c.warns {
				t.Fatalf("%d %q lines, want %d: %s", len(warns), settingsUnreadableMsg, c.warns, buf.String())
			}
			for _, w := range warns {
				if w["level"] != "WARN" || w["upstream_status"] != c.upstream {
					t.Errorf("line = level %v upstream_status %v, want WARN %v", w["level"], w["upstream_status"], c.upstream)
				}
			}
		})
	}
}

func TestRegister_ABodyWithoutAPasswordAnswers202(t *testing.T) {
	for _, mode := range []struct {
		name    string
		forward bool
	}{{"forwarding gateway", true}, {"non-forwarding gateway", false}} {
		for _, body := range []string{`{"email":"` + regEmail + `"}`, registerBody(regEmail, "")} {
			t.Run(mode.name+" "+body, func(t *testing.T) {
				fake := settingsGoTrue(t, answer(http.StatusOK, `{"mailer_autoconfirm":false}`))

				rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, nopLog(), mode.forward), body)

				requirePending202(t, rec)
				got := signupPasswords(t, fake)
				if len(got) != 1 {
					t.Fatalf("GoTrue saw %d signups, want 1: %v", len(got), callNames(fake))
				}
				requireRandomPassword(t, got[0], "")
			})
		}
	}
}

func TestRegister_AMissingEmailAnswers400(t *testing.T) {
	for _, body := range []string{`{}`, `{"password":"x"}`} {
		t.Run(body, func(t *testing.T) {
			fake := settingsGoTrue(t, answer(http.StatusOK, `{"mailer_autoconfirm":true}`))

			rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, nopLog(), true), body)

			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
			}
			if got := errorBody(t, rec); got != "email is required" {
				t.Errorf("error = %q, want %q", got, "email is required")
			}
			if n := len(fake.Calls()); n != 0 {
				t.Errorf("GoTrue saw %d calls, want none: %v", n, callNames(fake))
			}
		})
	}
}

func TestRegister_ANonForwardingGatewayNeverReadsSettings(t *testing.T) {
	fake := settingsGoTrue(t, answer(http.StatusOK, `{"mailer_autoconfirm":true}`))

	rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, nopLog(), false), registerBody(regEmail, regPassword))

	requirePending202(t, rec)
	if got, want := callNames(fake), []string{"POST /signup"}; !slices.Equal(got, want) {
		t.Fatalf("GoTrue calls = %v, want %v", got, want)
	}
	requireRandomPassword(t, signupPasswords(t, fake)[0], regPassword)
}

func TestRegister_NoPasswordReachesALogLine(t *testing.T) {
	const canary = "settings-body-canary-7k2"
	body := func(v string) http.HandlerFunc {
		return answer(http.StatusOK, `{"mailer_autoconfirm":`+v+`,"canary":"`+canary+`"}`)
	}
	rows := []struct {
		name       string
		forward    bool
		settings   http.HandlerFunc
		callerSent bool
		warns      int
	}{
		{"autoconfirm true", true, body("true"), true, 0},
		{"autoconfirm false", true, body("false"), false, 0},
		{"settings unreadable", true, body(`"true"`), false, 1},
		{"non-forwarding gateway", false, body("true"), false, 0},
	}
	for _, c := range rows {
		t.Run(c.name, func(t *testing.T) {
			fake := settingsGoTrue(t, c.settings)
			log, buf := captureLog()

			rec, _ := serveRegisterFrom(t.Context(), registerHandler(fake.URL, testClient(), 0, log, c.forward), registerBody(regEmail, regPassword))

			requirePending202(t, rec)
			sent := signupPasswords(t, fake)
			if len(sent) != 1 || (sent[0] == regPassword) != c.callerSent {
				t.Fatalf("mode not in effect: caller's password forwarded = %v, want %v", len(sent) == 1 && sent[0] == regPassword, c.callerSent)
			}
			if n := len(recordsNamed(t, buf, settingsUnreadableMsg)); n != c.warns {
				t.Fatalf("%d %q lines, want %d: %s", n, settingsUnreadableMsg, c.warns, buf.String())
			}
			for _, secret := range []string{regPassword, sent[0], regEmail, canary} {
				if strings.Contains(buf.String(), secret) {
					t.Errorf("a log line holds a secret of %d characters: %s", len(secret), buf.String())
				}
			}
		})
	}
}

func TestRegister_StoredAnswersStayAsTypedAndMailNamesAreNeutralised(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	rec := doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail,
		map[string]any{"display_name": " Ada https://evil.com ", "workspace_name": "www.evil.com Ltd"}))

	requirePending202(t, rec)
	data, _ := signupData(t, fake).(map[string]any)
	wantReg := map[string]any{"display_name": "Ada https://evil.com", "workspace_name": "www.evil.com Ltd"}
	if !reflect.DeepEqual(data["registration"], wantReg) {
		t.Errorf("registration = %v, want %v", data["registration"], wantReg)
	}
	wantNames := map[string]any{}
	for k, v := range accountmail.MailNames("www.evil.com Ltd", "Ada https://evil.com") {
		wantNames[k] = v
	}
	// The literal key is what confirmation.html reads.
	if !reflect.DeepEqual(data["mail_names"], wantNames) {
		t.Errorf("mail_names = %v, want %v", data["mail_names"], wantNames)
	}
}

func TestRegister_NoAnswersSendNoMailNames(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)

	requirePending202(t, doRegister(t, fake.URL, nil, registerBodyWithAnswers(regEmail, nil)))

	if data, _ := signupData(t, fake).(map[string]any); data != nil {
		if _, has := data[accountmail.MailNamesMetadataKey]; has {
			t.Errorf("signup data %v carries mail_names without answers", data)
		}
	}
}

func doRegisterWith(t *testing.T, h http.Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/auth/register", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	h.ServeHTTP(rec, req)
	return rec
}

// spentShare is a share whose hour window already holds its one send.
func spentShare(t *testing.T) *RegistrationMail {
	t.Helper()
	m := NewRegistrationMail("registration-mail", 1, 100, time.Now)
	if spent, err := m.Admit(); spent != "" || err != nil {
		t.Fatalf("priming Admit = (%q, %v)", spent, err)
	}
	return m
}

func registerWithShare(url *url.URL, log *slog.Logger, tokens accountmail.TokenFunc, m *RegistrationMail) http.Handler {
	if log == nil {
		log = slog.New(slog.DiscardHandler)
	}
	return RegisterHandler(url, testClient(), 0, log, noPendingInvite, tokens, false, m)
}

func TestRegister_ShareRefusalMakesNoGoTrueCallAndNoTokenLookup(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	lookups := 0
	tokens := func(context.Context, string) (string, error) { lookups++; return "tok", nil }
	h := registerWithShare(fake.URL, nil, tokens, NewRegistrationMail("registration-mail", 1, 100, time.Now))

	for range 2 {
		requirePending202(t, doRegisterWith(t, h, registerBody(regEmail, regPassword)))
	}
	if n := len(fake.Calls()); n != 1 {
		t.Errorf("GoTrue saw %d /signup calls, want 1", n)
	}
	if lookups != 1 {
		t.Errorf("token func called %d times, want 1", lookups)
	}
}

func TestRegister_ResendAndRegisterSpendOneShare(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	share := NewRegistrationMail("registration-mail", 2, 100, time.Now)
	register := registerWithShare(fake.URL, nil, nil, share)
	resend := ResendVerificationHandler(fake.URL, testClient(), 0, resendThrottle(time.Now), true, slog.New(slog.DiscardHandler), share)

	requirePending202(t, doRegisterWith(t, register, registerBody(regEmail, regPassword)))
	rec, _ := serveResend(t.Context(), resend, resendBody("ada@corp.example"))
	requireAccepted(t, rec, "resend")
	requirePending202(t, doRegisterWith(t, register, registerBody(regEmail, regPassword)))

	var paths []string
	for _, c := range fake.Calls() {
		paths = append(paths, c.Path)
	}
	if !slices.Equal(paths, []string{"/signup", "/resend"}) {
		t.Errorf("GoTrue saw %v, want [/signup /resend]", paths)
	}
}

func TestRegister_A4xxRefundsTheShare(t *testing.T) {
	for _, c := range []struct {
		name   string
		status int
		body   string
	}{
		{"422 user_already_exists", 422, `{"code":422,"error_code":"user_already_exists","msg":"User already registered"}`},
		{"429 cooldown", 429, gtOverEmailSendRateLimit},
		{"429 cap", 429, `{"code":429,"error_code":"over_email_send_rate_limit","msg":"email rate limit exceeded"}`},
		{"400", 400, gtValidationFailed},
	} {
		t.Run(c.name, func(t *testing.T) {
			fake := sequenceGoTrue(t, gtAnswer{c.status, c.body}, gtAnswer{200, gtNewUser})
			h := registerWithShare(fake.URL, nil, nil, NewRegistrationMail("registration-mail", 1, 100, time.Now))
			doRegisterWith(t, h, registerBody(regEmail, regPassword))
			doRegisterWith(t, h, registerBody(regEmail, regPassword))
			if n := len(fake.Calls()); n != 2 {
				t.Errorf("GoTrue saw %d calls, want 2: a 4xx must refund the share", n)
			}
		})
	}
}

func TestRegister_A2xx5xxOrTransportErrorKeepsTheSpend(t *testing.T) {
	for _, c := range []struct {
		name string
		url  func(t *testing.T) *url.URL
	}{
		{"200", func(t *testing.T) *url.URL { return newFakeGoTrue(t, 200, gtNewUser).URL }},
		{"500", func(t *testing.T) *url.URL { return newFakeGoTrue(t, 500, gtInternal).URL }},
		{"transport error", closedURL},
	} {
		t.Run(c.name, func(t *testing.T) {
			share := NewRegistrationMail("registration-mail", 1, 100, time.Now)
			doRegisterWith(t, registerWithShare(c.url(t), nil, nil, share), registerBody(regEmail, regPassword))
			second := newFakeGoTrue(t, 200, gtNewUser)
			doRegisterWith(t, registerWithShare(second.URL, nil, nil, share), registerBody(regEmail, regPassword))
			if n := len(second.Calls()); n != 0 {
				t.Errorf("second register reached GoTrue %d times, want 0", n)
			}
		})
	}
}

func TestRegister_AnUnreadableShareIsTheSame202AndSendsNothing(t *testing.T) {
	const floor = 100 * time.Millisecond
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	share := NewRegistrationMail("registration-mail", 10, 30, time.Now)
	share.Shared(deadPool(t), slog.New(slog.DiscardHandler))
	h := RegisterHandler(fake.URL, testClient(), floor, slog.New(slog.DiscardHandler), noPendingInvite, nil, false, share)

	start := time.Now()
	rec := doRegisterWith(t, h, registerBody(regEmail, regPassword))
	requirePending202(t, rec)
	if time.Since(start) < floor {
		t.Errorf("answered before the %v floor", floor)
	}
	if n := len(fake.Calls()); n != 0 {
		t.Errorf("GoTrue saw %d calls, want 0", n)
	}
}

func TestRegister_ShareRefusalLogsTheWindowAndNoAddress(t *testing.T) {
	fake := newFakeGoTrue(t, http.StatusOK, gtNewUser)
	log, buf := captureLog()
	doRegisterWith(t, registerWithShare(fake.URL, log, nil, spentShare(t)), registerBody(regEmail, regPassword))

	recs := recordsNamed(t, buf, "registration: mail share spent")
	if len(recs) != 1 || recs[0]["level"] != "WARN" || recs[0]["share"] != "hour" {
		t.Fatalf("records = %v, want one WARN with share=hour", recs)
	}
	if strings.Contains(buf.String(), "@") || strings.Contains(buf.String(), regEmail) {
		t.Errorf("log holds an address: %s", buf.String())
	}
}
