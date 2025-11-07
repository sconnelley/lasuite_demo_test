# Drive Worker Dockerfile for Railway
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
RUN git clone --depth 1 --branch ${DRIVE_REPO_BRANCH} ${DRIVE_REPO_URL} drive

# ---- Back-end builder image ----
FROM base AS back-builder

WORKDIR /builder

# Copy backend from cloned repo
COPY --from=repo-cloner /workspace/drive/src/backend /builder

RUN mkdir /install && \
  pip install --prefix=/install .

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
RUN chmod g=u /etc/passwd

# Copy installed python dependencies
COPY --from=back-builder /install /usr/local

# Copy drive application
COPY --from=repo-cloner /workspace/drive/src/backend /app/

WORKDIR /app

# Generate compiled translation messages
RUN DJANGO_CONFIGURATION=Build \
    python manage.py compilemessages

# Entrypoint for user management
ENTRYPOINT [ "/usr/local/bin/entrypoint" ]

# ---- Production worker image ----
FROM core AS worker-production

# Create writable directory for Celery Beat schedule file (before switching to unprivileged user)
RUN mkdir -p /data/celery && \
    chown -R root:root /data/celery && \
    chmod -R g+w /data/celery

# Un-privileged user running the application
ARG DOCKER_USER=1000
USER ${DOCKER_USER}

# Run migrations then start celery worker with beat
# Use /data/celery for Celery Beat schedule file (writable by runtime user)
CMD ["sh", "-c", "python manage.py migrate --noinput && celery -A drive.celery_app worker --task-events --beat -l INFO -c ${DJANGO_CELERY_CONCURRENCY:-2} -Q celery,default --schedule=/data/celery/celerybeat-schedule"]
