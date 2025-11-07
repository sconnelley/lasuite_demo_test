# Docs Frontend Dockerfile for Railway
# Clones the Docs repository during build, then uses the same structure as Docs's Dockerfile
# v1.0.2

# Get Docs repo URL and branch from build args
ARG DOCS_REPO_URL=https://github.com/sconnelley/lasuite_docs.git
ARG DOCS_REPO_BRANCH=main

# ---- Clone Docs repository ----
FROM python:3.13.3-alpine AS repo-cloner

ARG DOCS_REPO_URL
ARG DOCS_REPO_BRANCH

# Install git
RUN apk add --no-cache git

WORKDIR /workspace

# Clone Docs repository
# Remove --depth 1 to ensure we get the latest commit (Railway may cache shallow clones)
# This ensures Railway pulls the absolute latest commit from GitHub
RUN git clone --branch ${DOCS_REPO_BRANCH} ${DOCS_REPO_URL} docs

# Pull latest changes to ensure we have the absolute latest commit
RUN cd docs && git pull origin ${DOCS_REPO_BRANCH} && \
    echo "=== Building Docs Frontend v.1.0.16 ===" && \
    echo "Git commit: $(git rev-parse HEAD)" && \
    echo "Git commit short: $(git rev-parse --short HEAD)" && \
    echo "Git commit message: $(git log -1 --pretty=%B)" && \
    echo "Git commit date: $(git log -1 --pretty=%ci)" && \
    CURRENT_COMMIT=$(git rev-parse --short HEAD) && \
    echo "Current commit SHA: ${CURRENT_COMMIT}"

# ---- Frontend dependencies stage ----
FROM node:24-alpine AS frontend-deps

WORKDIR /home/frontend/

COPY --from=repo-cloner /workspace/docs/src/frontend/package.json ./package.json
COPY --from=repo-cloner /workspace/docs/src/frontend/yarn.lock ./yarn.lock
COPY --from=repo-cloner /workspace/docs/src/frontend/apps/impress/package.json ./apps/impress/package.json
COPY --from=repo-cloner /workspace/docs/src/frontend/packages/eslint-plugin-docs/package.json ./packages/eslint-plugin-docs/package.json

RUN yarn install --frozen-lockfile

COPY --from=repo-cloner /workspace/docs/.dockerignore ./.dockerignore
COPY --from=repo-cloner /workspace/docs/src/frontend/.prettierrc.js ./.prettierrc.js
COPY --from=repo-cloner /workspace/docs/src/frontend/packages/eslint-plugin-docs ./packages/eslint-plugin-docs
COPY --from=repo-cloner /workspace/docs/src/frontend/apps/impress ./apps/impress

# ---- Frontend builder (with intermediate impress stage) ----
FROM frontend-deps AS impress

WORKDIR /home/frontend/apps/impress

# Tilt will rebuild impress target so, we dissociate impress and impress-builder 
# to avoid rebuilding the app at every changes.
FROM impress AS impress-builder

WORKDIR /home/frontend/apps/impress

ARG API_ORIGIN
ENV NEXT_PUBLIC_API_ORIGIN=${API_ORIGIN}

ARG API_VERSION
ENV NEXT_PUBLIC_API_VERSION=${API_VERSION}

# NEXT_PUBLIC_BASE_PATH can be set as environment variable in Railway
# Defaults to /docs if not set
ARG NEXT_PUBLIC_BASE_PATH=/docs
ENV NEXT_PUBLIC_BASE_PATH=${NEXT_PUBLIC_BASE_PATH}

ARG SW_DEACTIVATED=true
ENV NEXT_PUBLIC_SW_DEACTIVATED=${SW_DEACTIVATED}

ARG PUBLISH_AS_MIT=true
ENV NEXT_PUBLIC_PUBLISH_AS_MIT=${PUBLISH_AS_MIT}

# Debug: Print environment variables to verify they're set
RUN echo "=== Environment Variables ===" && \
    echo "API_ORIGIN=${API_ORIGIN}" && \
    echo "API_VERSION=${API_VERSION}" && \
    echo "NEXT_PUBLIC_BASE_PATH=${NEXT_PUBLIC_BASE_PATH}" && \
    echo "NEXT_PUBLIC_API_ORIGIN=${NEXT_PUBLIC_API_ORIGIN}" && \
    echo "NEXT_PUBLIC_API_VERSION=${NEXT_PUBLIC_API_VERSION}" && \
    echo "SW_DEACTIVATED=${SW_DEACTIVATED}" && \
    echo "PUBLISH_AS_MIT=${PUBLISH_AS_MIT}"

# Verify basePath will be read from environment variable
# The next.config.js file now reads basePath from NEXT_PUBLIC_BASE_PATH
RUN echo "=== Verifying basePath configuration ===" && \
    grep -q "basePath.*process.env.NEXT_PUBLIC_BASE_PATH" next.config.js || \
    (echo "ERROR: basePath not configured to read from NEXT_PUBLIC_BASE_PATH in next.config.js" && exit 1)

RUN yarn build

# ---- Frontend production image (Nginx) ----
FROM nginxinc/nginx-unprivileged:alpine3.22 AS frontend-production

# Upgrade system packages to install security updates
USER root
RUN apk update && \
  apk upgrade && \
  rm -rf /var/cache/apk/*

COPY --from=impress-builder \
    /home/frontend/apps/impress/out \
    /usr/share/nginx/html

# Use original Docs nginx config
USER root
COPY --from=repo-cloner /workspace/docs/src/frontend/apps/impress/conf/default.conf /etc/nginx/conf.d
COPY --from=repo-cloner /workspace/docs/docker/files/usr/local/bin/entrypoint /usr/local/bin/entrypoint

# Un-privileged user running the application
ARG DOCKER_USER=101
USER ${DOCKER_USER}

ENTRYPOINT [ "/usr/local/bin/entrypoint" ]

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]

