# Drive Backend Dockerfile for Railway
# Clones the Drive repository during build, then uses the same structure as Drive's Dockerfile

# Get Drive repo URL and branch from build args
ARG DRIVE_REPO_URL=https://github.com/sconnelley/lasuite_drive.git
ARG DRIVE_REPO_BRANCH=main

# ---- base image to inherit from ----
FROM python:3.12.6-alpine3.20 AS base

# Upgrade pip to its latest release to speed up dependencies installation
RUN python -m pip install --upgrade pip setuptools

# Upgrade system packages to install security updates
RUN apk update && \
  apk upgrade && \
  apk add git

# ---- Clone Drive repository ----
FROM base AS repo-cloner

ARG DRIVE_REPO_URL
ARG DRIVE_REPO_BRANCH

WORKDIR /workspace

# Clone Drive repository
# Remove --depth 1 to ensure we get the latest commit (Railway may cache shallow clones)
# This ensures Railway pulls the absolute latest commit from GitHub
RUN git clone --branch ${DRIVE_REPO_BRANCH} ${DRIVE_REPO_URL} drive

# Show git commit hash to verify which version is being built
RUN cd drive && echo "=== Building Drive Backend ===" && \
    echo "Git commit: $(git rev-parse HEAD)" && \
    echo "Git commit short: $(git rev-parse --short HEAD)" && \
    echo "Git commit message: $(git log -1 --pretty=%B)" && \
    echo "Git commit date: $(git log -1 --pretty=%ci)" && \
    echo "Expected commit: caa1f36 (or later)" && \
    CURRENT_COMMIT=$(git rev-parse --short HEAD) && \
    if [ "$CURRENT_COMMIT" != "caa1f36" ]; then \
        echo "⚠ WARNING: Building from commit $CURRENT_COMMIT, expected caa1f36"; \
    else \
        echo "✓ Building from expected commit caa1f36"; \
    fi

# ---- Back-end builder image ----
FROM base AS back-builder

WORKDIR /builder

# Copy backend from cloned repo
COPY --from=repo-cloner /workspace/drive/src/backend /builder

RUN mkdir /install && \
  pip install --prefix=/install .

# ---- mails ----
FROM node:20 AS mail-builder

COPY --from=repo-cloner /workspace/drive/src/mail /mail/app

WORKDIR /mail/app

RUN yarn install --frozen-lockfile && \
    yarn build

# ---- static link collector ----
FROM base AS link-collector
ARG DRIVE_STATIC_ROOT=/data/static

# Install pango & rdfind
RUN apk add \
  pango \
  rdfind

# Copy installed python dependencies
COPY --from=back-builder /install /usr/local

# Copy drive application
COPY --from=repo-cloner /workspace/drive/src/backend /app/

WORKDIR /app

# collectstatic
RUN DJANGO_CONFIGURATION=Build \
    python manage.py collectstatic --noinput

# Replace duplicated file by a symlink to decrease the overall size of the
# final image
RUN rdfind -makesymlinks true -followsymlinks true -makeresultsfile false ${DRIVE_STATIC_ROOT}

# ---- Core application image ----
FROM base AS core

ENV PYTHONUNBUFFERED=1

# Install required system libs
RUN apk add \
  cairo \
  file \
  font-noto \
  font-noto-emoji \
  gettext \
  gdk-pixbuf \
  libffi-dev \
  pandoc \
  pango \
  shared-mime-info

RUN wget https://svn.apache.org/repos/asf/httpd/httpd/trunk/docs/conf/mime.types -O /etc/mime.types

# Copy entrypoint
COPY --from=repo-cloner /workspace/drive/docker/files/usr/local/bin/entrypoint /usr/local/bin/entrypoint

# Give the "root" group the same permissions as the "root" user on /etc/passwd
# to allow a user belonging to the root group to add new users; typically the
# docker user (see entrypoint).
RUN chmod g=u /etc/passwd

# Copy installed python dependencies
COPY --from=back-builder /install /usr/local

# Copy drive application
COPY --from=repo-cloner /workspace/drive/src/backend /app/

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

ARG DRIVE_STATIC_ROOT=/data/static

# Gunicorn
RUN mkdir -p /usr/local/etc/gunicorn
COPY --from=repo-cloner /workspace/drive/docker/files/usr/local/etc/gunicorn/drive.py /usr/local/etc/gunicorn/drive.py

# Copy statics (already collected and compressed during build)
COPY --from=link-collector ${DRIVE_STATIC_ROOT} ${DRIVE_STATIC_ROOT}

# Copy mails
COPY --from=mail-builder /mail/backend/core/templates/mail /app/core/templates/mail

# Un-privileged user running the application
ARG DOCKER_USER=1000
USER ${DOCKER_USER}

# Run migrations then start Gunicorn
# Static files are already collected during build, no need to run collectstatic at runtime
# Use Railway's PORT if set, otherwise default to 8000
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn -c /usr/local/etc/gunicorn/drive.py --bind 0.0.0.0:${PORT:-8000} drive.wsgi:application"]
