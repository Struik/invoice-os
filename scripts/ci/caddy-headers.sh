#!/usr/bin/env bash
# scripts/ci/caddy-headers.sh: runs the root Caddyfile in the sites' non-root serve stage (--cap-drop ALL) and
# asserts every response carries the security headers and the per-image script policy, Cache-Control is right per response class, the
# host redirects answer as the LB did, and a site with /404.html serves only its built addresses. Needs docker and curl.
set -uo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
# Skip Caddy 2.11.8: its try_files matches a bare directory (the strict fixture catches it). 2.11.9 passes this script.
img=caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 # pinned equal to frontend/*/Dockerfile by TestCaddyPins_RepoPinned
# The app serve stage's RUN and USER lines on the pinned base: the user and capabilities the sites ship.
stage=$(sed -n '/^FROM caddy:/,$p' "$root/frontend/app/Dockerfile" | grep -E '^(RUN|USER)[[:space:]]')
run_img="caddy-headers-nonroot:$$"
printf 'FROM %s\n%s\n' "$img" "$stage" | docker build -q -t "$run_img" - >/dev/null || exit 1
name="caddy-headers-$$"
pname="caddy-headers-policy-$$"
sname="caddy-headers-strict-$$"
p2name="caddy-headers-port-$$"
iname="caddy-headers-iap-$$"
stub="caddy-headers-stub-$$"
net="caddy-headers-net-$$"
site=$(mktemp -d)
ssite=$(mktemp -d)
policy=$(mktemp)
trap 'docker rm -f "$name" "$sname" "$pname" "$p2name" "$iname" "$stub" >/dev/null 2>&1; docker network rm "$net" >/dev/null 2>&1; docker rmi -f "$run_img" >/dev/null 2>&1; rm -rf "$site" "$ssite" "$policy"' EXIT INT TERM HUP

mkdir -p "$site/assets"
echo '<!doctype html><title>SPA-INDEX</title>' >"$site/index.html"
echo 'console.log(1)' >"$site/assets/index-abc123.js"

# A Linux bind mount keeps the mktemp modes (0700/0600), which nobody cannot read.
chmod 755 "$site"; chmod 644 "$policy"

docker run -d --name "$name" --cap-drop ALL -p 127.0.0.1::8080 \
  -v "$root/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$site:/srv:ro" "$run_img" >/dev/null || exit 1
port=$(docker port "$name" 8080/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$port/health" && break; sleep 0.2; done

fail=0
uid=$(docker exec "$name" awk '/^Uid:/{print $2}' /proc/1/status 2>/dev/null)
echo "caddy uid ${uid:-?}"
{ [ -n "$uid" ] && [ "$uid" != 0 ]; } || { echo "FAIL: Caddy runs as uid '$uid', want non-root"; fail=1; }
# Copied from the Caddyfile's first header block; the CSP line is $csp.
want_hdrs=(
  "x-frame-options: DENY"
  "x-content-type-options: nosniff"
  "referrer-policy: strict-origin-when-cross-origin"
  "permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()"
)
csp="content-security-policy: frame-ancestors 'none'"
# sec <label> <headers-text>: each security header and the CSP line appears exactly once.
sec() {
  local l=$1 h=$2 w n
  for w in "$csp" "${want_hdrs[@]}"; do
    n=$(printf '%s\n' "$h" | tr -d '\r' | grep -Fxic -- "$w")
    [ "$n" = 1 ] || { echo "FAIL $l: '$w' x$n, want 1"; fail=1; }
  done
}
# cc <port> <path> <want> [-sI]: want no-cache, no-store or - (no Cache-Control line). Status must be 200, or 404 for no-store.
cc() {
  local flag=${4:--s} h n code want=200
  [ "$3" = no-store ] && want=404
  h=$(curl -s${flag#-s} -o /dev/null -D - "http://127.0.0.1:$1$2" | tr -d '\r')
  code=$(printf '%s\n' "$h" | head -n1 | cut -d' ' -f2)
  [ "$code" = "$want" ] || { echo "FAIL $2: want $want, got '$code'"; fail=1; }
  n=$(printf '%s\n' "$h" | grep -ic '^cache-control:')
  if [ "$3" = - ]; then
    [ "$n" = 0 ] || { echo "FAIL $2: Cache-Control present, want none"; fail=1; }
  else
    [ "$n" = 1 ] && printf '%s\n' "$h" | grep -qix "cache-control: $3" || { echo "FAIL $2: want one Cache-Control: $3"; fail=1; }
  fi
}
# cond <port> <path> <req-header> <validator-header> <cache>: 304 on revalidation, with the security headers and
# the Cache-Control a 200 would carry (no-cache or - for none).
cond() {
  local v h code n
  v=$(curl -s -o /dev/null -D - "http://127.0.0.1:$1$2" | tr -d '\r' | sed -n "s/^$4: //Ip")
  [ -n "$v" ] || { echo "FAIL $2: no $4 to revalidate with"; fail=1; return; }
  h=$(curl -s -o /dev/null -D - -H "$3: $v" "http://127.0.0.1:$1$2" | tr -d '\r')
  code=$(printf '%s\n' "$h" | head -n1 | cut -d' ' -f2)
  echo "$2 ($3) -> $code"
  [ "$code" = 304 ] || { echo "FAIL $2 with $3: want 304, got $code"; fail=1; }
  sec "$2 $3" "$h"
  n=$(printf '%s\n' "$h" | grep -ic '^cache-control:')
  if [ "$5" = - ]; then [ "$n" = 0 ] || { echo "FAIL $2 304: Cache-Control present, want none"; fail=1; }
  else [ "$n" = 1 ] && printf '%s\n' "$h" | grep -qix "cache-control: $5" || { echo "FAIL $2 304: want one Cache-Control: $5"; fail=1; }; fi
}

for path in / /invoices/42 /.env /assets/index-abc123.js /health /library/health /check/health /assets/index-abc123.js.map; do
  hdrs=$(curl -s -o /dev/null -D - "http://127.0.0.1:$port$path" | tr -d '\r')
  code=$(printf '%s\n' "$hdrs" | head -n1)
  echo "$path -> $code"
  [ -n "$hdrs" ] || { echo "FAIL $path: no response"; fail=1; continue; }
  sec "$path" "$hdrs"
done

# Policy container: the SPA fixture with a build's csp.txt mounted; every response carries that text.
printf '%s' "script-src 'self' https://sentinel.example; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" >"$policy"
docker run -d --name "$pname" --cap-drop ALL -p 127.0.0.1::8080 -v "$root/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v "$policy:/etc/caddy/csp.txt:ro" -v "$site:/srv:ro" "$run_img" >/dev/null || exit 1
pport=$(docker port "$pname" 8080/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$pport/health" && break; sleep 0.2; done
pcsp="content-security-policy: $(cat "$policy")"
csp=$pcsp
for path in / /invoices/42 /.env /assets/index-abc123.js /health /library/health /check/health /assets/index-abc123.js.map; do
  hdrs=$(curl -s -o /dev/null -D - "http://127.0.0.1:$pport$path" | tr -d '\r')
  echo "policy $path -> $(printf '%s\n' "$hdrs" | head -n1)"
  [ -n "$hdrs" ] || { echo "FAIL policy $path: no response"; fail=1; continue; }
  sec "policy $path" "$hdrs"
done
cond "$pport" / If-None-Match etag no-cache
csp="content-security-policy: frame-ancestors 'none'"

# row <port> <path> <want-status> <marker>: asserts status, body marker (- = empty body) and the security headers.
# Optional 5th arg: -sI for a HEAD row (no body to match).
row() {
  local p=$1 path=$2 want=$3 marker=$4 flag=${5:--s} hdrs body code
  hdrs=$(mktemp "$ssite/h.XXXXXX")
  body=$(curl -s${flag#-s} -o - -D "$hdrs" "http://127.0.0.1:$p$path" | tr -d '\r')
  code=$(head -n1 "$hdrs" | cut -d' ' -f2)
  echo "$path -> $code"
  [ "$code" = "$want" ] || { echo "FAIL $path: want $want, got $code"; fail=1; }
  if [ "$flag" = "-sI" ]; then :
  elif [ "$marker" = "-" ]; then [ -z "$body" ] || { echo "FAIL $path: body not empty"; fail=1; }
  else printf '%s' "$body" | grep -q -- "$marker" || { echo "FAIL $path: body lacks $marker"; fail=1; }; fi
  sec "$path" "$(cat "$hdrs")"
  rm -f "$hdrs"
}

# SPA fixture (app, consoles): every path keeps the index.html fallback.
row "$port" /invoices/42 200 'SPA-INDEX'
row "$port" /.env 200 'SPA-INDEX'
row "$port" /library/health 200 '^OK$'
row "$port" /check/health 200 '^OK$'
row "$port" /assets/index-abc123.js.map 404 -
cc "$port" / no-cache
cc "$port" /invoices/42 no-cache
cc "$port" /invoices/42 no-cache -sI
cc "$port" /assets/index-abc123.js -
cond "$port" / If-None-Match etag no-cache
cond "$port" /assets/index-abc123.js If-Modified-Since last-modified -

# Strict fixture (landing, library): a site that ships /404.html. docker cp, not a bind mount:
# a macOS bind mount is case-insensitive and would serve /Privacy.
mkdir -p "$ssite/fx/privacy" "$ssite/fx/invite" "$ssite/fx/assets" "$ssite/fx/library/invoices/import-files" "$ssite/fx/library/_landing/assets" "$ssite/fx/check"
echo '<!doctype html><title>STRICT-INDEX</title>' >"$ssite/fx/index.html"
echo '<!doctype html><meta name="robots" content="noindex"><title>NOTFOUND-PAGE</title>' >"$ssite/fx/404.html"
echo '<!doctype html><title>PRIVACY-PAGE</title>' >"$ssite/fx/privacy/index.html"
echo '<!doctype html><title>INVITE-PAGE</title>' >"$ssite/fx/invite/index.html"
echo '<!doctype html><title>LIBRARY-HOME</title>' >"$ssite/fx/library/index.html"
echo '<!doctype html><title>LIBRARY-GROUP</title>' >"$ssite/fx/library/invoices/index.html"
echo '<!doctype html><title>LIBRARY-FEATURE</title>' >"$ssite/fx/library/invoices/import-files/index.html"
echo '<!doctype html><title>CHECK-HOME</title>' >"$ssite/fx/check/index.html"
echo 'console.log(2)' >"$ssite/fx/library/_landing/assets/index-abc123.js"
echo 'console.log(1)' >"$ssite/fx/assets/index-abc123.js"
echo 'User-agent: *' >"$ssite/fx/robots.txt"
echo 'BUILD-SHA' >"$ssite/fx/build.txt"
docker create --name "$sname" --cap-drop ALL -p 127.0.0.1::8080 -v "$root/Caddyfile:/etc/caddy/Caddyfile:ro" "$run_img" >/dev/null \
  && docker cp "$ssite/fx/." "$sname:/srv" && docker start "$sname" >/dev/null || exit 1
sport=$(docker port "$sname" 8080/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$sport/health" && break; sleep 0.2; done

# Wrong addresses: 404 with the 404.html body, never the index.html one.
for path in /.env /nope-xyz /Privacy /sitemap.xml /404.html /index.html /privacy/index.html /privacy/x \
  /library/nope /library/invoices/nope /library/Invoices /library/index.html /library/invoices/index.html /library/_landing/ \
  /PRIVACY /INDEX.HTML '/404.html?x=1' /library/404.html /library/INVOICES /library/invoices/import-files/x /assets/ /check/nope; do
  row "$sport" "$path" 404 NOTFOUND-PAGE
done
row "$sport" /nope-xyz 404 NOTFOUND-PAGE -sI
# The 404 sends no validators and answers conditionals with the full page.
nfh=$(curl -s -o /dev/null -D - "http://127.0.0.1:$sport/nope-xyz" | tr -d '\r')
printf '%s\n' "$nfh" | grep -qi '^etag:\|^last-modified:' && { echo "FAIL /nope-xyz: 404 carries a validator"; fail=1; }
for cond in 'If-None-Match: *' 'If-Modified-Since: Fri, 01 Jan 2100 00:00:00 GMT'; do
  cb=$(curl -s -H "$cond" -w '|%{http_code}' "http://127.0.0.1:$sport/nope-xyz")
  { [ "${cb##*|}" = 404 ] && printf '%s' "$cb" | grep -q NOTFOUND-PAGE; } || { echo "FAIL /nope-xyz with $cond: want 404 with the not-found body"; fail=1; }
done
petag=$(curl -s -o /dev/null -D - "http://127.0.0.1:$sport/privacy" | tr -d '\r' | sed -n 's/^[Ee][Tt]ag: //p')
cb=$(curl -s -H "If-None-Match: $petag" -w '|%{http_code}' "http://127.0.0.1:$sport/nope-xyz")
{ [ "${cb##*|}" = 404 ] && printf '%s' "$cb" | grep -q NOTFOUND-PAGE; } || { echo "FAIL /nope-xyz with a page ETag: want 404 with the not-found body"; fail=1; }
row "$sport" /library/index.html 404 NOTFOUND-PAGE -sI
# Real addresses: 200 with their own body.
for r in '/|STRICT-INDEX' '/?signin=ready|STRICT-INDEX' '/?verified=1|STRICT-INDEX' '/?verify=failed|STRICT-INDEX' \
  '/?reset=1|STRICT-INDEX' '/?confirm=1|STRICT-INDEX' '/?confirm=invite|STRICT-INDEX' '/?forgot|STRICT-INDEX' \
  '/privacy|PRIVACY-PAGE' '/privacy/|PRIVACY-PAGE' '/invite|INVITE-PAGE' '/robots.txt|User-agent' '/build.txt|BUILD-SHA' \
  '/assets/index-abc123.js|console.log(1)' '/library/_landing/assets/index-abc123.js|console.log(2)' \
  '/library|LIBRARY-HOME' '/library/|LIBRARY-HOME' '/library/invoices|LIBRARY-GROUP' '/library/invoices/|LIBRARY-GROUP' \
  '/library/invoices/import-files|LIBRARY-FEATURE' '/library/invoices/import-files/|LIBRARY-FEATURE' \
  '/library//invoices|LIBRARY-GROUP' '//privacy|PRIVACY-PAGE' '/privacy?x=1|PRIVACY-PAGE' '/health|^OK$' '/library/health|^OK$' \
  '/check|CHECK-HOME' '/check/|CHECK-HOME' '/check/health|^OK$'; do
  row "$sport" "${r%%|*}" 200 "${r#*|}"
done
row "$sport" /privacy 200 PRIVACY-PAGE -sI
row "$sport" /library/invoices 200 LIBRARY-GROUP -sI
row "$sport" /assets/index-abc123.js.map 404 -
row "$sport" /library/_landing/assets/index-abc123.js.map 404 -
row "$sport" /privacy.map 404 -
for p in / /privacy /privacy/ /library /library/invoices/import-files /check/; do cc "$sport" "$p" no-cache; done
for p in /assets/index-abc123.js /library/_landing/assets/index-abc123.js /robots.txt; do cc "$sport" "$p" -; done
for p in /nope-xyz /index.html; do cc "$sport" "$p" no-store; done
cc "$sport" /nope-xyz no-store -sI
cond "$sport" /privacy If-None-Match etag no-cache
curl -s -o /dev/null -w '%{content_type}' "http://127.0.0.1:$sport/library/_landing/assets/index-abc123.js" | grep -qi javascript \
  || { echo "FAIL: /library/_landing/assets js is not javascript"; fail=1; }

# Host redirects: "host path want-location"; wants are newAddressOf (e2e/smoke/oldAddresses.ts) on https.
redirects='ascomply.com / https://www.ascomply.com/
ascomply.com /blog/x?q=1 https://www.ascomply.com/blog/x?q=1
blog.ascomply.com / https://www.ascomply.com/blog/
blog.ascomply.com /blog https://www.ascomply.com/blog
blog.ascomply.com /blog/ https://www.ascomply.com/blog/
blog.ascomply.com /blogger https://www.ascomply.com/blog/blogger
blog.ascomply.com /subscribe?t=1 https://www.ascomply.com/blog/subscribe?t=1
blog.ascomply.com /Blog/x https://www.ascomply.com/blog/Blog/x
library.ascomply.com / https://www.ascomply.com/library/
library.ascomply.com /library https://www.ascomply.com/library
library.ascomply.com /library/invoices https://www.ascomply.com/library/invoices
library.ascomply.com /libraryx https://www.ascomply.com/library/libraryx
library.ascomply.com /invoices/x?q=1 https://www.ascomply.com/library/invoices/x?q=1
library.ascomply.com /Library/x https://www.ascomply.com/library/Library/x'
nrows=0
for rp in "$port" "$pport"; do
[ "$rp" = "$pport" ] && csp=$pcsp
while read -r h path want; do
  nrows=$((nrows + 1))
  hdrs=$(curl -s -o /dev/null -D - -H "Host: $h" "http://127.0.0.1:$rp$path" | tr -d '\r')
  code=$(printf '%s\n' "$hdrs" | head -n1 | cut -d' ' -f2)
  loc=$(printf '%s\n' "$hdrs" | sed -n 's/^[Ll]ocation: //p')
  sec "$h$path" "$hdrs"
  echo "$h$path -> $code $loc"
  { [ "$code" = 301 ] && [ "$loc" = "$want" ]; } || { echo "FAIL $h$path: want 301 $want"; fail=1; }
done <<<"$redirects"
done
csp="content-security-policy: frame-ancestors 'none'"
[ "$nrows" -gt 0 ] || { echo "FAIL: no redirect rows"; fail=1; }
# A host that is not an old address must serve, not redirect.
code=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: www.ascomply.com" "http://127.0.0.1:$port/blog/x")
[ "$code" = 200 ] || { echo "FAIL: www.ascomply.com/blog/x answered $code, want 200"; fail=1; }
# The 404 must really be the maps rule, or the check above proves nothing.
curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/assets/index-abc123.js.map" | grep -qx 404 \
  || { echo "FAIL: *.map did not answer 404"; fail=1; }
# /auth/iap-session: the console hosts proxy a POST to the upstream; every other host and method stays on the SPA.
# The stub (busybox nc) logs each request it receives to /tmp/req.log and answers 201 STUB-BODY.
stubsh="$ssite/stub.sh"
cat >"$stubsh" <<'STUB'
#!/bin/sh
cl=0
{
  echo REQ
  while IFS= read -r line; do
    line=$(printf '%s' "$line" | tr -d '\r')
    [ -z "$line" ] && break
    echo "$line"
    case $line in [Cc]ontent-[Ll]ength:*) cl=${line#*: };; esac
  done
  echo BODY; head -c "$cl"; echo
} >>/tmp/req.log
printf 'HTTP/1.1 201 Created\r\nContent-Type: text/plain\r\nContent-Length: 9\r\nConnection: close\r\n\r\nSTUB-BODY'
STUB
chmod 755 "$stubsh"
docker network create "$net" >/dev/null || exit 1
docker run -d --name "$stub" --network "$net" --cap-drop ALL -v "$stubsh:/stub.sh:ro" --entrypoint sh "$run_img" \
  -c ': >/tmp/req.log; while true; do nc -l -p 9000 -e /stub.sh; done' >/dev/null || exit 1
docker run -d --name "$iname" --network "$net" --cap-drop ALL -p 127.0.0.1::8080 -e "IAP_SESSION_UPSTREAM=http://$stub:9000" \
  -v "$root/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$site:/srv:ro" "$run_img" >/dev/null || exit 1
iport=$(docker port "$iname" 8080/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$iport/health" && break; sleep 0.2; done
sleep 1
# iap <host> <method>: sends the request with a fresh stub log; sets iresp (status|body) and ilog (what the stub saw).
iap() {
  docker exec "$stub" sh -c ': >/tmp/req.log'
  if [ "$2" = POST ]; then
    iresp=$(curl -s -X POST -H "Host: $1" -H 'x-goog-iap-jwt-assertion: JWT-ABC' -H 'X-Console-Iap-Assertion: FORGED' \
      -H 'Cookie: sid=secret' -A 'UA-iap/1.0' \
      --data 'payload-xyz' -w '|%{http_code}' "http://127.0.0.1:$iport/auth/iap-session")
  else
    iresp=$(curl -s -H "Host: $1" -w '|%{http_code}' "http://127.0.0.1:$iport/auth/iap-session")
  fi
  ilog=$(docker exec "$stub" cat /tmp/req.log | tr -d '\r')
}
for h in ops.ascomply.com sup.ascomply.com; do
  iap "$h" POST
  echo "iap-session $h -> ${iresp##*|}"
  { [ "${iresp##*|}" = 201 ] && [ "${iresp%|*}" = STUB-BODY ]; } || { echo "FAIL iap-session $h: want the stub's 201 STUB-BODY, got '$iresp'"; fail=1; }
  # The load balancer strips x-goog-iap-jwt-assertion before api, so the assertion travels as X-Console-Iap-Assertion.
  for w in 'POST /auth/iap-session HTTP/1.1' 'x-console-iap-assertion: JWT-ABC' 'user-agent: UA-iap/1.0' "host: $stub:9000" payload-xyz; do
    grep -Fxiq -- "$w" <<<"$ilog" || { echo "FAIL iap-session $h: upstream did not see '$w'"; fail=1; }
  done
  grep -iq '^cookie:' <<<"$ilog" && { echo "FAIL iap-session $h: Cookie reached the upstream"; fail=1; }
  grep -iq '^x-goog-iap-jwt-assertion:' <<<"$ilog" && { echo "FAIL iap-session $h: x-goog-iap-jwt-assertion reached the upstream"; fail=1; }
  grep -q 'FORGED' <<<"$ilog" && { echo "FAIL iap-session $h: the client's X-Console-Iap-Assertion reached the upstream"; fail=1; }
done
for c in 'console-pr-1-x.a.run.app POST' 'app.ascomply.com POST' 'ops.ascomply.com GET' 'sup.ascomply.com GET'; do
  iap ${c% *} ${c#* }
  echo "iap-session local $c -> ${iresp##*|}"
  [ -z "$ilog" ] || { echo "FAIL iap-session $c: reached the upstream"; fail=1; }
  case $iresp in *STUB-BODY*) echo "FAIL iap-session $c: answered by the upstream"; fail=1;; esac
done
# PORT=9090: the Caddyfile's listen port follows PORT, which the deployed container sets.
docker run -d --name "$p2name" --cap-drop ALL -e PORT=9090 -p 127.0.0.1::9090 \
  -v "$root/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$site:/srv:ro" "$run_img" >/dev/null || exit 1
p2port=$(docker port "$p2name" 9090/tcp | head -n1 | sed 's/.*://')
for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$p2port/health" && break; sleep 0.2; done
code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$p2port/health")
echo "PORT=9090 /health -> $code"
[ "$code" = 200 ] || { echo "FAIL: PORT=9090 /health answered $code, want 200"; fail=1; }
exit "$fail"
