# Docs Backend Dockerfile for Railway
# Clones the Docs repository during build, then uses the same structure as Docs's Dockerfile

# Get Docs repo URL and branch from build args
ARG DOCS_REPO_URL=https://github.com/sconnelley/lasuite_docs.git
ARG DOCS_REPO_BRANCH=main

# ---- base image to inherit from ----
FROM python:3.13.3-alpine AS base

# Upgrade pip to its latest release to speed up dependencies installation
RUN python -m pip install --upgrade pip setuptools

# Upgrade system packages to install security updates
RUN apk update && \
  apk upgrade --no-cache && \
  apk add --no-cache git

# ---- Clone Docs repository ----
FROM base AS repo-cloner

ARG DOCS_REPO_URL
ARG DOCS_REPO_BRANCH

WORKDIR /workspace

# Clone Docs repository
# Remove --depth 1 to ensure we get the latest commit (Railway may cache shallow clones)
# This ensures Railway pulls the absolute latest commit from GitHub
RUN git clone --branch ${DOCS_REPO_BRANCH} ${DOCS_REPO_URL} docs

# Pull latest changes to ensure we have the absolute latest commit
RUN cd docs && git pull origin ${DOCS_REPO_BRANCH} && \
    echo "=== Building Docs Backend v.1.0.15 ===" && \
    echo "Git commit: $(git rev-parse HEAD)" && \
    echo "Git commit short: $(git rev-parse --short HEAD)" && \
    echo "Git commit message: $(git log -1 --pretty=%B)" && \
    echo "Git commit date: $(git log -1 --pretty=%ci)" && \
    CURRENT_COMMIT=$(git rev-parse --short HEAD) && \
    echo "Current commit SHA: ${CURRENT_COMMIT}"

# ---- Back-end builder image ----
FROM base AS back-builder

WORKDIR /builder

# Install Rust and Cargo using Alpine's package manager (required for some Python deps)
RUN apk add --no-cache \
  build-base \
  libffi-dev \
  rust \
  cargo

# Copy backend from cloned repo
COPY --from=repo-cloner /workspace/docs/src/backend /builder

RUN mkdir /install && \
  pip install --prefix=/install .

# ---- mails ----
FROM node:24 AS mail-builder

COPY --from=repo-cloner /workspace/docs/src/mail /mail/app

WORKDIR /mail/app

RUN yarn install --frozen-lockfile && \
    yarn build

# ---- static link collector ----
FROM base AS link-collector
ARG IMPRESS_STATIC_ROOT=/data/static

# Install pango & rdfind
RUN apk add --no-cache \
  pango \
  rdfind

# Copy installed python dependencies
COPY --from=back-builder /install /usr/local

# Copy docs application
COPY --from=repo-cloner /workspace/docs/src/backend /app/

WORKDIR /app

# collectstatic
RUN DJANGO_CONFIGURATION=Build \
    python manage.py collectstatic --noinput

# Replace duplicated file by a symlink to decrease the overall size of the
# final image
RUN rdfind -makesymlinks true -followsymlinks true -makeresultsfile false ${IMPRESS_STATIC_ROOT}

# ---- Core application image ----
FROM base AS core

ENV PYTHONUNBUFFERED=1

# Install required system libs
RUN apk add --no-cache \
  cairo \
  file \
  font-noto \
  font-noto-emoji \
  gettext \
  gdk-pixbuf \
  libffi-dev \
  pango \
  shared-mime-info

RUN wget https://svn.apache.org/repos/asf/httpd/httpd/trunk/docs/conf/mime.types -O /etc/mime.types

# Copy entrypoint
COPY --from=repo-cloner /workspace/docs/docker/files/usr/local/bin/entrypoint /usr/local/bin/entrypoint

# Give the "root" group the same permissions as the "root" user on /etc/passwd
# to allow a user belonging to the root group to add new users; typically the
# docker user (see entrypoint).
RUN chmod g=u /etc/passwd

# Copy installed python dependencies
COPY --from=back-builder /install /usr/local

# Link certifi certificate from a static path /cert/cacert.pem to avoid issues
# when python is upgraded and the path to the certificate changes.
# The space between print and the ( is intended otherwise the git lint is failing
RUN mkdir /cert && \
    path=`python -c 'import certifi;print (certifi.where())'` && \
    mv $path /cert/ && \
    ln -s /cert/cacert.pem $path

# Copy docs application
COPY --from=repo-cloner /workspace/docs/src/backend /app/

WORKDIR /app

# Verify logout callback URL is present in URLs
RUN echo "=== Verifying logout callback URL ===" && \
    grep -q 'logout-callback' core/urls.py && \
    grep -q 'oidc_logout_callback' core/urls.py && \
    echo "✓ Logout callback URL found in core/urls.py" && \
    grep -q 'OIDCLogoutCallbackView' core/authentication/views.py && \
    echo "✓ OIDCLogoutCallbackView found in core/authentication/views.py" || \
    (echo "✗ ERROR: Logout callback URL or view NOT found" && exit 1)

# Generate compiled translation messages
RUN DJANGO_CONFIGURATION=Build \
    python manage.py compilemessages

# We wrap commands run in this container by the following entrypoint that
# creates a user on-the-fly with the container user ID (see USER) and root group
# ID.
ENTRYPOINT [ "/usr/local/bin/entrypoint" ]

# ---- Production image ----
FROM core AS backend-production

ARG IMPRESS_STATIC_ROOT=/data/static

# Remove apk cache, we don't need it anymore
RUN rm -rf /var/cache/apk/*

# Gunicorn
RUN mkdir -p /usr/local/etc/gunicorn
COPY --from=repo-cloner /workspace/docs/docker/files/usr/local/etc/gunicorn/impress.py /usr/local/etc/gunicorn/impress.py

# Copy statics (already collected and compressed during build)
COPY --from=link-collector ${IMPRESS_STATIC_ROOT} ${IMPRESS_STATIC_ROOT}

# Copy mails
COPY --from=mail-builder /mail/backend/core/templates/mail /app/core/templates/mail

# Un-privileged user running the application
ARG DOCKER_USER=1000
USER ${DOCKER_USER}

# Run migrations then start Gunicorn
# Static files are already collected during build, no need to run collectstatic at runtime
# Use Railway's PORT if set, otherwise default to 8000
# Note: --bind on command line overrides bind in config file
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn -c /usr/local/etc/gunicorn/impress.py --bind 0.0.0.0:${PORT:-8000} impress.wsgi:application"]

