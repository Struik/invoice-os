# Multi-stage; build context is the repo root (needs internal/platform/buildsha.txt).
# No BuildKit syntax-pragma line: root Dockerfile:11-14 -- it would re-arm the Docker
# Hub egress trap on the largest image in the fleet. No BuildKit cache mounts either
# (.claude/rules/add-service.md).
#
# Python 3.12: onnxruntime==1.29.0 floors at >=3.11, docling at >=3.10. Pulled
# through mirror.gcr.io for the same egress reason as the root Dockerfile.

# ---- deps: pinned installs + model prefetch (EXTR-03 story sec. 5) ----
FROM mirror.gcr.io/library/python:3.12.16-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14 AS deps
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}"
WORKDIR /build
COPY sidecar/docling/torch.lock sidecar/docling/requirements.lock sidecar/docling/pip_check_guard.py ./
# One index per step. --no-deps: the locks are the full closure, with opencv-python-headless
# in place of rapidocr's opencv-python; the guard fails on any other missing dependency.
RUN pip install --no-cache-dir --require-hashes --no-deps --index-url https://download.pytorch.org/whl/cpu -r torch.lock \
    && pip install --no-cache-dir --require-hashes --no-deps --index-url https://pypi.org/simple -r requirements.lock \
    && python3 pip_check_guard.py

# Layout + TableFormer only (no code/formula, no picture classifier). Baked at build:
# with DOCLING_ARTIFACTS_PATH set, Docling refuses to fetch at runtime.
COPY sidecar/docling/fetch_docling_models.py .
RUN python3 fetch_docling_models.py

# RapidOCR English (onnxruntime backend) fetched separately -- see the script's own
# docstring: official host first (short timeout, one retry), pinned HF mirror on
# failure, hash-verified either way.
COPY sidecar/docling/fetch_rapidocr_models.py .
RUN python3 fetch_rapidocr_models.py

# ---- test: deps + dev deps (pytest/httpx/ruff) + app + tests, the real pinned stack ----
# `docker build --target test -f sidecar/docling/Dockerfile -t docling:test .` then
# `docker run --rm -v "$PWD:/repo:ro" -e REPO_ROOT=/repo docling:test` -- the one command
# CI and a local dev both use to run the Test-Spec suite (T-03-1..9,13,14 need docling
# importable; nothing here skips them). The mount is read by test_pins.py/test_fixtures.py
# (see tests/conftest.py) for the repo-scanning specs; the run stage's own build context
# needs nothing mounted, only this stage.
FROM deps AS test
# Deps venv as built here; ci.yml's docling-freeze diffs it with the canary's run image.
RUN pip freeze > /build/deps.freeze
COPY sidecar/docling/requirements-dev.lock .
RUN pip install --no-cache-dir --require-hashes --no-deps --index-url https://pypi.org/simple -r requirements-dev.lock \
    && python3 pip_check_guard.py
ENV DOCLING_ARTIFACTS_PATH=/opt/docling-models
WORKDIR /app
COPY sidecar/docling/app.py sidecar/docling/buildinfo.py sidecar/docling/convert.py sidecar/docling/geometry.py sidecar/docling/sentry_setup.py sidecar/docling/sentryfilter.py sidecar/docling/pip_check_guard.py sidecar/docling/fetch_docling_models.py sidecar/docling/pyproject.toml ./
COPY sidecar/docling/tests ./tests
# Same non-root user the run stage uses below, not just for parity: running as root
# makes chmod 000 a no-op (root bypasses the DAC check), which was silently defeating
# test_healthz_reports_dev_when_build_file_is_unreadable. appuser needs write access to
# /app for pytest's cache dir; /opt/venv and /opt/docling-models stay root-owned but
# world-readable from the deps stage's RUN steps, which is all this stage reads from them.
RUN useradd --no-create-home --uid 1000 --shell /usr/sbin/nologin appuser \
    && chown -R appuser:appuser /app
USER appuser
CMD ["pytest", "-v"]

# ---- run: venv + models + app, non-root ----
FROM mirror.gcr.io/library/python:3.12.16-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14 AS run
RUN useradd --no-create-home --uid 1000 --shell /usr/sbin/nologin appuser
COPY --from=deps /opt/venv /opt/venv
COPY --from=deps /opt/docling-models /opt/docling-models
ENV PATH="/opt/venv/bin:${PATH}" \
    DOCLING_ARTIFACTS_PATH=/opt/docling-models
WORKDIR /app
COPY sidecar/docling/app.py sidecar/docling/buildinfo.py sidecar/docling/convert.py sidecar/docling/geometry.py sidecar/docling/sentry_setup.py sidecar/docling/sentryfilter.py ./
# Overwrites the sidecar/docling/build.txt placeholder ("dev") with the sha
# scripts/ci/stamp-build-sha.sh wrote -- same mechanism the four SPA Dockerfiles
# use for /build.txt.
COPY internal/platform/buildsha.txt ./build.txt
USER appuser
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080}"]
