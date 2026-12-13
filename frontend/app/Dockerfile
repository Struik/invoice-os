# Build context MUST be the repo root: the pnpm workspace shares one root
# lockfile and @invoice-os/design-tokens is resolved via workspace:*.

# ---- Build: install the whole workspace, build just this app ----
FROM mirror.gcr.io/library/node:22.24.0-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS build
WORKDIR /repo
# Use the pnpm version pinned in root package.json#packageManager.
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
# Vite bakes VITE_* at build time. CI passes each value as a build arg
# (same mechanism the shared Go Dockerfile uses for SERVICE); declare it and promote it
# to an env var so `vite build` sees it. Unset → empty → the app runs as a pure
# client-side mock (frontend/app/src/auth.ts: gatewayBase() returns null), so the
# default showcase build and the smoke suite are unaffected.
ARG VITE_GATEWAY_URL
ENV VITE_GATEWAY_URL=$VITE_GATEWAY_URL
# Same mechanism, for Sign out's landing-page redirect (M4-21-10). Unset → landingBase()
# returns null (frontend/app/src/auth.ts) rather than routing to a hardcoded deploy.
ARG VITE_LANDING_URL
ENV VITE_LANDING_URL=$VITE_LANDING_URL
ARG VITE_LIBRARY_URL
ENV VITE_LIBRARY_URL=$VITE_LIBRARY_URL
ARG VITE_BLOG_URL
ENV VITE_BLOG_URL=$VITE_BLOG_URL
ARG VITE_SUPPORT_URL
ENV VITE_SUPPORT_URL=$VITE_SUPPORT_URL
# Empty means Sentry off; `set-sentry-off` blanks it in forks.
ARG VITE_SENTRY_DSN
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
# Operator test-event digest; empty leaves the trigger uninstalled.
ARG VITE_SENTRY_TEST_DIGEST
ENV VITE_SENTRY_TEST_DIGEST=$VITE_SENTRY_TEST_DIGEST
ARG VITE_HUBSPOT_PORTAL_ID
ENV VITE_HUBSPOT_PORTAL_ID=$VITE_HUBSPOT_PORTAL_ID
ARG VITE_GA_MEASUREMENT_ID
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
# The release fallback when no release is stamped.
ARG BUILD_SHA
ENV VITE_BUILD_SHA=${BUILD_SHA}
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN pnpm --filter @invoice-os/app build

# ---- Serve: Caddy static server with SPA fallback + /health ----
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS serve
# 8080 needs no capability; a non-root exec of a file-capable binary fails under --cap-drop ALL.
RUN setcap -r /usr/bin/caddy
USER nobody:nobody
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/frontend/app/csp.txt /etc/caddy/csp.txt
COPY --from=build /repo/frontend/app/dist /srv
# The commit under test, stamped by scripts/ci/stamp-build-sha.sh before the image build
# and served at /build.txt. Caddy answers /health from memory before touching the
# filesystem, so it can never carry a build; the deploy gate reads this instead and
# blocks until the SPA under test is the one actually being served.
COPY --from=build /repo/internal/platform/buildsha.txt /srv/build.txt
