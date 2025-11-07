# Docs Y-Provider Dockerfile for Railway
# Clones the Docs repository during build, then uses the same structure as Docs's Y-Provider Dockerfile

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
RUN git clone --branch ${DOCS_REPO_BRANCH} ${DOCS_REPO_URL} docs

# Pull latest changes to ensure we have the absolute latest commit
RUN cd docs && git pull origin ${DOCS_REPO_BRANCH} && \
    echo "=== Building Docs YProvider v.1.0.11 ===" && \
    echo "Git commit: $(git rev-parse HEAD)" && \
    echo "Git commit short: $(git rev-parse --short HEAD)" && \
    echo "Git commit message: $(git log -1 --pretty=%B)" && \
    echo "Git commit date: $(git log -1 --pretty=%ci)" && \
    CURRENT_COMMIT=$(git rev-parse --short HEAD) && \
    echo "Current commit SHA: ${CURRENT_COMMIT}"

# ---- Base image ----
FROM node:22-alpine AS base

# Upgrade system packages to install security updates
RUN apk update && \
  apk upgrade && \
  rm -rf /var/cache/apk/*

# ---- Y-Provider dependencies ----
FROM base AS y-provider-deps

WORKDIR /home/frontend/

COPY --from=repo-cloner /workspace/docs/src/frontend/package.json ./package.json
COPY --from=repo-cloner /workspace/docs/src/frontend/yarn.lock ./yarn.lock
COPY --from=repo-cloner /workspace/docs/src/frontend/servers/y-provider/package.json ./servers/y-provider/package.json
COPY --from=repo-cloner /workspace/docs/src/frontend/packages/eslint-plugin-docs/package.json ./packages/eslint-plugin-docs/package.json

RUN yarn install --frozen-lockfile

COPY --from=repo-cloner /workspace/docs/src/frontend/packages/eslint-plugin-docs ./packages/eslint-plugin-docs
COPY --from=repo-cloner /workspace/docs/src/frontend/servers/y-provider ./servers/y-provider

# ---- Y-Provider builder ----
FROM y-provider-deps AS y-provider-builder

WORKDIR /home/frontend/servers/y-provider
RUN yarn build

# ---- Y-Provider production ----
FROM base AS y-provider

WORKDIR /home/frontend/

COPY --from=repo-cloner /workspace/docs/src/frontend/package.json ./package.json
COPY --from=repo-cloner /workspace/docs/src/frontend/yarn.lock ./yarn.lock
COPY --from=repo-cloner /workspace/docs/src/frontend/servers/y-provider/package.json ./servers/y-provider/package.json

WORKDIR /home/frontend/servers/y-provider

COPY --from=y-provider-builder \
    /home/frontend/servers/y-provider/dist \
    ./dist

RUN NODE_ENV=production yarn install --frozen-lockfile

# Remove npm, contains CVE related to cross-spawn and we don't use it.
RUN rm -rf /usr/local/bin/npm /usr/local/lib/node_modules/npm

# Un-privileged user running the application
ARG DOCKER_USER=1000
USER ${DOCKER_USER}

# Copy entrypoint
COPY --from=repo-cloner /workspace/docs/docker/files/usr/local/bin/entrypoint /usr/local/bin/entrypoint
ENTRYPOINT [ "/usr/local/bin/entrypoint" ]

EXPOSE 4444

CMD ["yarn", "start"]

