# Drive Frontend Dockerfile for Railway
# Clones the Drive repository during build, then uses the same structure as Drive's Dockerfile

# Get Drive repo URL and branch from build args
ARG DRIVE_REPO_URL=https://github.com/sconnelley/lasuite_drive.git
ARG DRIVE_REPO_BRANCH=main

# ---- Clone Drive repository ----
FROM python:3.12.6-alpine3.20 AS repo-cloner

ARG DRIVE_REPO_URL
ARG DRIVE_REPO_BRANCH

# Install git
RUN apk add --no-cache git

WORKDIR /workspace

# Clone Drive repository
# Remove --depth 1 to ensure we get the latest commit (Railway may cache shallow clones)
# This ensures Railway pulls the absolute latest commit from GitHub
RUN git clone --branch ${DRIVE_REPO_BRANCH} ${DRIVE_REPO_URL} drive

# Show git commit hash to verify which version is being built
RUN cd drive && echo "=== Building Drive Frontend ===" && \
    echo "Git commit: $(git rev-parse HEAD)" && \
    echo "Git commit short: $(git rev-parse --short HEAD)" && \
    echo "Git commit message: $(git log -1 --pretty=%B)"

# ---- Frontend dependencies stage ----
FROM node:22-alpine AS frontend-deps

WORKDIR /home/frontend/

COPY --from=repo-cloner /workspace/drive/src/frontend/package.json ./package.json
COPY --from=repo-cloner /workspace/drive/src/frontend/yarn.lock ./yarn.lock
COPY --from=repo-cloner /workspace/drive/src/frontend/apps/drive/package.json ./apps/drive/package.json

RUN yarn install --frozen-lockfile

COPY --from=repo-cloner /workspace/drive/.dockerignore ./.dockerignore
COPY --from=repo-cloner /workspace/drive/src/frontend/apps/drive ./apps/drive

# ---- Frontend builder (with intermediate drive stage) ----
FROM frontend-deps AS drive

WORKDIR /home/frontend/apps/drive

RUN yarn build-theme

# Tilt will rebuild drive target so, we dissociate drive and drive-builder 
# to avoid rebuilding the app at every changes.
FROM drive AS drive-builder

WORKDIR /home/frontend/apps/drive

ARG API_ORIGIN
ENV NEXT_PUBLIC_API_ORIGIN=${API_ORIGIN}

ARG API_VERSION
ENV NEXT_PUBLIC_API_VERSION=${API_VERSION}

# Debug: Print environment variables to verify they're set
RUN echo "=== Environment Variables ===" && \
    echo "API_ORIGIN=${API_ORIGIN}" && \
    echo "API_VERSION=${API_VERSION}" && \
    echo "NEXT_PUBLIC_API_ORIGIN=${NEXT_PUBLIC_API_ORIGIN}" && \
    echo "NEXT_PUBLIC_API_VERSION=${NEXT_PUBLIC_API_VERSION}"

# Verify Next.js can see the environment variable during build
RUN node -e "console.log('Next.js will see NEXT_PUBLIC_API_VERSION:', process.env.NEXT_PUBLIC_API_VERSION || 'NOT SET')"

# Test the URL construction logic with the actual environment variable
RUN node -e "const fullVersion = process.env.NEXT_PUBLIC_API_VERSION || 'v1.0'; if (fullVersion.includes('/')) { const [prefix, version] = fullVersion.split('/'); const versionPart = version.startsWith('v') ? version : \`v\${version}\`; console.log('Constructed URL:', \`/api/\${prefix}/\${versionPart}/\`); } else { const versionPath = fullVersion.startsWith('v') ? fullVersion : \`v\${fullVersion}\`; console.log('Constructed URL:', \`/api/\${versionPath}/\`); }"

# Add basePath to Next.js config for deployment under /drive subpath
# Next.js will generate all routes with /drive/ prefix when basePath is set
# This ensures router.push() and all navigation uses /drive/ prefix
RUN sed -i 's/reactStrictMode: false,/reactStrictMode: false,\n  basePath: "\/drive",/' next.config.ts

# Verify basePath was added correctly
RUN grep -q 'basePath: "/drive"' next.config.ts || (echo "ERROR: basePath not found in next.config.ts" && exit 1)

# Patch functions that use window.location.href with relative paths to respect basePath
# This fixes redirects that bypass Next.js router
# Use node -e with escaped newlines to avoid linter issues with heredoc
RUN node -e 'const fs=require("fs");const g="const getBasePath = () => (typeof window !== \"undefined\" && window.location.pathname.startsWith(\"/drive/\")) ? \"/drive\" : \"\";";let u=fs.readFileSync("src/features/explorer/utils/utils.ts","utf8");if(!u.includes("getBasePath")){u=g+"\n\n"+u;}u=u.replace(/window\.location\.href = `\$\{prefix\}\/explorer\/items\/\$\{item\.id\}`;/g,g+"\n  const basePath = getBasePath() || prefix || \"\";\n  window.location.href = `\${basePath}/explorer/items/\${item.id}`;");fs.writeFileSync("src/features/explorer/utils/utils.ts",u);let f=fs.readFileSync("src/features/api/fetchApi.ts","utf8");if(!f.includes("getBasePath")){f=g+"\n\n"+f;}f=f.replace(/window\.location\.href = url;/g,"const basePath = getBasePath();\n  window.location.href = basePath + url;");fs.writeFileSync("src/features/api/fetchApi.ts",f);let s=fs.readFileSync("src/pages/sdk/index.tsx","utf8");if(!s.includes("getBasePath")){s=g+"\n\n"+s;}s=s.replace(/window\.location\.href = url;/g,"const basePath = getBasePath();\n    window.location.href = basePath + url;");fs.writeFileSync("src/pages/sdk/index.tsx",s);'

# Verify patches were applied
RUN grep -q 'const basePath = getBasePath' src/features/explorer/utils/utils.ts || (echo "ERROR: utils.ts patch not applied" && exit 1)
RUN grep -q 'const basePath = getBasePath' src/features/api/fetchApi.ts || (echo "ERROR: fetchApi.ts patch not applied" && exit 1)
RUN grep -q 'const basePath = getBasePath' src/pages/sdk/index.tsx || (echo "ERROR: sdk/index.tsx patch not applied" && exit 1)

# Verify the double 'v' fix is present in utils.ts
RUN echo "=== Verifying double 'v' fix ===" && \
    grep -q 'version.startsWith("v")' src/features/api/utils.ts && \
    echo "✓ Double 'v' fix is present in utils.ts" && \
    echo "Relevant code:" && \
    grep -A 2 'version.startsWith("v")' src/features/api/utils.ts || \
    (echo "✗ ERROR: Double 'v' fix NOT found in utils.ts" && exit 1)

RUN yarn build

# ---- Frontend production image (Nginx) ----
FROM nginxinc/nginx-unprivileged:alpine3.22 AS frontend-production

# Upgrade system packages to install security updates
USER root
RUN apk update && \
  apk upgrade && \
  rm -rf /var/cache/apk/*

COPY --from=drive-builder \
    /home/frontend/apps/drive/out \
    /usr/share/nginx/html

# Use original Drive nginx config (no modifications)
USER root
COPY --from=repo-cloner /workspace/drive/src/frontend/apps/drive/conf/default.conf /etc/nginx/conf.d
COPY --from=repo-cloner /workspace/drive/docker/files/usr/local/bin/entrypoint /usr/local/bin/entrypoint

# Un-privileged user running the application
ARG DOCKER_USER=101
USER ${DOCKER_USER}

ENTRYPOINT [ "/usr/local/bin/entrypoint" ]

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]

