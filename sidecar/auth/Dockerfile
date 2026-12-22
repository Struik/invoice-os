# Wrapper stage. The golang tag equals go.mod; TestGoPins_RepoAgree fails when they differ.
FROM mirror.gcr.io/library/golang:1.26.12-alpine@sha256:4d2cf55d41880773be5cf6ad35fbdd53d3555d44e476a7892594482eac973bbe AS wrap
WORKDIR /src
COPY go.mod go.sum ./
COPY cmd/authsentry cmd/authsentry
COPY internal/platform internal/platform
RUN CGO_ENABLED=0 go build -o /out/authsentry ./cmd/authsentry

# The tag and digest live here only; internal/tools/idppin reads them for every other consumer.
# ghcr.io, not Docker Hub: Docker Hub rate-limits anonymous CI pulls.
FROM ghcr.io/supabase/auth:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e
COPY --from=wrap /out/authsentry /usr/local/bin/authsentry

# Environment-independent settings. The rate-limit header is the one the gateway sends (platform.HeaderUserIP). Per-environment values and secrets are set on the Cloud Run service.
ENV GOTRUE_DB_DRIVER=postgres \
    GOTRUE_DB_MAX_POOL_SIZE=10 \
    GOTRUE_JWT_AUD=authenticated \
    GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    GOTRUE_JWT_EXP=3600 \
    GOTRUE_DISABLE_SIGNUP=true \
    GOTRUE_MAILER_AUTOCONFIRM=false \
    GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED=true \
    GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_URI=pg-functions://postgres/public/custom_access_token_hook \
    GOTRUE_SMTP_HOST=smtp.resend.com \
    GOTRUE_SMTP_PORT=465 \
    GOTRUE_SMTP_USER=resend \
    GOTRUE_SMTP_ADMIN_EMAIL=no-reply@ascomply.com \
    GOTRUE_SMTP_SENDER_NAME=ASComply \
    GOTRUE_LOG_LEVEL=info \
    GOTRUE_MAILER_OTP_LENGTH=10 \
    GOTRUE_MAILER_OTP_EXP=3600 \
    GOTRUE_PASSWORD_MIN_LENGTH=10 \
    GOTRUE_SESSIONS_TIMEBOX=720h \
    GOTRUE_SESSIONS_INACTIVITY_TIMEOUT=168h \
    GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true \
    GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=0 \
    GOTRUE_RATE_LIMIT_HEADER=X-User-Address

# The upstream image sets CMD ["auth"] and no ENTRYPOINT. The wrapper runs its args as GoTrue.
ENTRYPOINT ["/usr/local/bin/authsentry"]
CMD ["auth"]
