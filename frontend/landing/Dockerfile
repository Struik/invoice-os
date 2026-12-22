# Build context MUST be the repo root: the pnpm workspace shares one root
# lockfile and @invoice-os/design-tokens is resolved via workspace:*.

# ---- Build: install the whole workspace, build just this app ----
FROM mirror.gcr.io/library/node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS build
WORKDIR /repo
# Use the pnpm version pinned in root package.json#packageManager.
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
# Vite bakes VITE_* at build time. CI passes each value as a build arg
# (same mechanism the shared Go Dockerfile uses for SERVICE); declare + promote each to an
# env var so `vite build` sees it — without this an injected value is silently dropped and
# `vite build` bakes an empty string (M4-21-10). Each is optional: unset leaves its
# feature off (see src/vite-env.d.ts) rather than routing to a hardcoded deploy.
ARG VITE_GATEWAY_URL
ENV VITE_GATEWAY_URL=$VITE_GATEWAY_URL
ARG VITE_APP_URL
ENV VITE_APP_URL=$VITE_APP_URL
ARG VITE_LIBRARY_URL
ENV VITE_LIBRARY_URL=$VITE_LIBRARY_URL
ARG VITE_BLOG_URL
ENV VITE_BLOG_URL=$VITE_BLOG_URL
ARG VITE_CHECK_URL
ENV VITE_CHECK_URL=$VITE_CHECK_URL
ARG VITE_OPS_URL
ENV VITE_OPS_URL=$VITE_OPS_URL
ARG VITE_SUPPORT_URL
ENV VITE_SUPPORT_URL=$VITE_SUPPORT_URL
ARG VITE_HUBSPOT_PORTAL_ID
ENV VITE_HUBSPOT_PORTAL_ID=$VITE_HUBSPOT_PORTAL_ID
ARG VITE_HUBSPOT_FORM_GUID
ENV VITE_HUBSPOT_FORM_GUID=$VITE_HUBSPOT_FORM_GUID
ARG VITE_GA_MEASUREMENT_ID
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID
ARG VITE_REGISTRATION_OPEN
ENV VITE_REGISTRATION_OPEN=$VITE_REGISTRATION_OPEN
# Empty means Sentry off; `set-sentry-off` blanks it in forks.
ARG VITE_SENTRY_DSN
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
# Operator test-event digest; empty leaves the trigger uninstalled.
ARG VITE_SENTRY_TEST_DIGEST
ENV VITE_SENTRY_TEST_DIGEST=$VITE_SENTRY_TEST_DIGEST
# The release fallback when no release is stamped.
ARG BUILD_SHA
ENV VITE_BUILD_SHA=${BUILD_SHA}
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN pnpm --filter @invoice-os/landing build

# ---- Serve: Caddy static server + /health; /srv/404.html makes it serve only built pages (404 otherwise) ----
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS serve
# 8080 needs no capability; a non-root exec of a file-capable binary fails under --cap-drop ALL.
RUN setcap -r /usr/bin/caddy
USER nobody:nobody
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/frontend/landing/dist /srv
# The commit under test, stamped by scripts/ci/stamp-build-sha.sh before the image build
# and served at /build.txt. Caddy answers /health from memory before touching the
# filesystem, so it can never carry a build; the deploy gate reads this instead and
# blocks until the SPA under test is the one actually being served.
COPY --from=build /repo/internal/platform/buildsha.txt /srv/build.txt
COPY --from=build /repo/frontend/landing/robots.txt /srv/robots.txt
