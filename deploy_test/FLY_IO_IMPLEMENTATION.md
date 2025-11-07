# Fly.io Implementation Guide

## Key Differences from Railway

### Automatic Service Discovery
- **Railway**: Manual DNS (`service.railway.internal`)
- **Fly.io**: Automatic DNS (`service.internal` - no `.railway`)

### No Gateway Needed
- **Railway**: Nginx gateway for path-based routing
- **Fly.io**: Built-in routing with `fly.toml` or Fly Proxy

### Simple Configuration
- **Railway**: `railway.json` per service + complex Nginx config
- **Fly.io**: Single `fly.toml` per service (or monorepo setup)

## Architecture Translation

### Current Railway Setup
```
Gateway (Nginx) → Routes to services
├── drive-backend
├── drive-frontend
├── drive-worker
├── docs-backend
├── docs-frontend
├── docs-worker
├── docs-yprovider
├── keycloak
├── frontend (hello-world)
├── postgresql
└── redis
```

### Fly.io Equivalent
```
Fly Proxy (automatic) → Routes to services
├── drive-backend (app: drive-backend)
├── drive-frontend (app: drive-frontend)
├── drive-worker (app: drive-worker)
├── docs-backend (app: docs-backend)
├── docs-frontend (app: docs-frontend)
├── docs-worker (app: docs-worker)
├── docs-yprovider (app: docs-yprovider)
├── keycloak (app: keycloak)
├── frontend (app: frontend)
├── postgresql (Fly Postgres)
└── redis (Fly Redis)
```

## Implementation Steps

### 1. Create Fly Apps

```bash
# Create apps for each service
fly apps create drive-backend
fly apps create drive-frontend
fly apps create drive-worker
fly apps create docs-backend
fly apps create docs-frontend
fly apps create docs-worker
fly apps create docs-yprovider
fly apps create keycloak
fly apps create frontend

# Create databases
fly postgres create --name lasuite-postgres
fly redis create --name lasuite-redis
```

### 2. Service Configuration (`fly.toml`)

#### Example: `drive-backend/fly.toml`

```toml
app = "drive-backend"
primary_region = "iad"  # or your preferred region

[build]
  dockerfile = "Dockerfile"

[env]
  PORT = "8000"
  DJANGO_CONFIGURATION = "Production"

# Automatic service discovery - no manual DNS needed!
# Other services can reach this via: http://drive-backend.internal:8000

[[services]]
  internal_port = 8000
  protocol = "tcp"
  
  [[services.ports]]
    handlers = ["http"]
    port = 80
    force_https = true
    
  # Health check
  [services.concurrency]
    type = "connections"
    hard_limit = 100
    soft_limit = 80

# Attach PostgreSQL
[[services]]
  internal_port = 5432
  protocol = "tcp"
  
[env]
  DATABASE_URL = "postgres://..."  # Auto-provided by Fly Postgres

# Attach Redis
[env]
  REDIS_URL = "redis://..."  # Auto-provided by Fly Redis
```

### 3. Service Discovery (Automatic!)

**No manual DNS configuration needed!**

#### Railway (Current):
```python
# Manual DNS
DATABASE_URL = "postgresql://user:pass@postgresql.railway.internal:5432/drive"
REDIS_URL = "redis://default:pass@redis.railway.internal:6379/0"
KEYCLOAK_URL = "http://keycloak.railway.internal:8080"
```

#### Fly.io:
```python
# Automatic service discovery
DATABASE_URL = os.getenv("DATABASE_URL")  # Auto-provided
REDIS_URL = os.getenv("REDIS_URL")  # Auto-provided
KEYCLOAK_URL = "http://keycloak.internal:8080"  # Automatic!
DRIVE_BACKEND_URL = "http://drive-backend.internal:8000"  # Automatic!
```

**Key**: Fly.io automatically creates DNS entries for all apps in the same organization:
- `service-name.internal` → Service IP
- Works across all apps in your org
- No manual configuration needed

### 4. Routing Options

#### Option A: Separate Domains (Simplest)

**Each app gets its own domain**:
```bash
fly domains add drive.yourdomain.com --app drive-frontend
fly domains add docs.yourdomain.com --app docs-frontend
fly domains add api.yourdomain.com --app drive-backend
```

**Pros**: Simple, no routing logic needed
**Cons**: Multiple domains, users navigate between domains

---

#### Option B: Single Domain with Path-Based Routing (Your Current Setup)

**You want**: `yourdomain.com/`, `yourdomain.com/drive/`, `yourdomain.com/docs/`

**Fly.io Solution**: Use a **Gateway Service** (similar to Railway, but simpler)

```toml
# gateway/fly.toml
app = "lasuite-gateway"

[build]
  dockerfile = "Dockerfile"  # Your Nginx Dockerfile

[[services]]
  internal_port = 80
  protocol = "tcp"
  
  [[services.ports]]
    handlers = ["http"]
    port = 80
    force_https = true

[env]
  # Gateway can reach other services via .internal DNS
  DRIVE_FRONTEND_URL = "http://drive-frontend.internal:8080"
  DOCS_FRONTEND_URL = "http://docs-frontend.internal:8080"
  DRIVE_BACKEND_URL = "http://drive-backend.internal:8000"
  DOCS_BACKEND_URL = "http://docs-backend.internal:8000"
  KEYCLOAK_URL = "http://keycloak.internal:8080"
```

**Gateway Nginx Config** (simplified - same as Railway but use `.internal`):

```nginx
# Same nginx.conf as Railway, but use .internal DNS
location /drive/ {
    proxy_pass http://drive-frontend.internal:8080/;
}

location /docs/ {
    proxy_pass http://docs-frontend.internal:8080/;
}

location /api/v1.0/drive/ {
    proxy_pass http://drive-backend.internal:8000;
}

location /api/v1.0/docs/ {
    proxy_pass http://docs-backend.internal:8000;
}

location /auth/ {
    proxy_pass http://keycloak.internal:8080/;
}

location / {
    proxy_pass http://frontend.internal:3000/;
}
```

**Key Difference from Railway**:
- Railway: `service.railway.internal` (manual DNS)
- Fly.io: `service.internal` (automatic DNS)

**Everything else stays the same!**

---

#### Option C: Fly Proxy with Path Routing (Advanced)

Fly Proxy supports path-based routing, but it's more complex:

```toml
# Root app with path routing
app = "lasuite"

[[services]]
  [[services.ports]]
    handlers = ["http"]
    port = 80

# Requires Fly Proxy configuration
# or use a gateway service (Option B is simpler)
```

**Recommendation**: Use **Option B** (Gateway Service) - it's the same as Railway but simpler service discovery.

### 5. Environment Variables

**Railway**: Set per service in dashboard
**Fly.io**: Set via CLI or `fly.toml`

```bash
# Set secrets (encrypted)
fly secrets set OIDC_RP_CLIENT_SECRET=xxx --app drive-backend
fly secrets set DJANGO_SECRET_KEY=xxx --app drive-backend

# Set environment variables
fly secrets set API_VERSION=drive/v1.0 --app drive-backend
fly secrets set OIDC_CALLBACK_PREFIX=drive --app drive-backend
```

Or in `fly.toml`:
```toml
[env]
  API_VERSION = "drive/v1.0"
  OIDC_CALLBACK_PREFIX = "drive"
  # Secrets should use fly secrets, not env vars
```

### 6. Database Configuration

**Railway**: Manual database creation
**Fly.io**: Automatic with Fly Postgres

```bash
# Create database
fly postgres create --name lasuite-postgres

# Attach to apps
fly postgres attach lasuite-postgres --app drive-backend
fly postgres attach lasuite-postgres --app docs-backend

# Create databases
fly postgres connect --app lasuite-postgres
# Then: CREATE DATABASE drive; CREATE DATABASE impress;
```

**Automatic Connection**:
- `DATABASE_URL` automatically provided to attached apps
- No manual connection strings needed

### 7. Networking & Communication

#### Backend-to-Backend Communication

**Railway**:
```nginx
# Manual Nginx routing
location /api/v1.0/drive/ {
    proxy_pass http://drive-backend.railway.internal:8000;
}
```

**Fly.io**:
```python
# Direct service-to-service (automatic DNS)
DRIVE_BACKEND_URL = "http://drive-backend.internal:8000"
DOCS_BACKEND_URL = "http://docs-backend.internal:8000"

# Or use Fly Proxy for public routing
DRIVE_BACKEND_URL = "https://api.yourdomain.com"
```

#### Frontend-to-Backend Communication

**Railway**: Frontend calls gateway, gateway routes to backend
**Fly.io**: Frontend calls backend directly (or via Fly Proxy)

```typescript
// Frontend can call backend directly
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.yourdomain.com";
// Or use service discovery for internal calls
const API_BASE = "http://drive-backend.internal:8000";  // Internal only
```

### 8. Deployment

**Railway**: `railway up` per service
**Fly.io**: `fly deploy` per service (or monorepo)

```bash
# Deploy all services
cd drive-backend && fly deploy
cd ../drive-frontend && fly deploy
cd ../docs-backend && fly deploy
# ... etc
```

**Or use monorepo**:
```toml
# Root fly.toml
[build]
  dockerfile = "services/drive-backend/Dockerfile"
  
[deploy]
  strategy = "immediate"
```

## Key Simplifications

### 1. Simpler Service Discovery
- ✅ Automatic `.internal` DNS (no `.railway.internal`)
- ✅ No manual DNS configuration
- ✅ Works across all apps in org

### 2. Gateway Service (If Needed for Path-Based Routing)

**If you want single domain with paths** (`/`, `/drive/`, `/docs/`):
- ✅ Keep gateway service (same as Railway)
- ✅ But use `.internal` DNS (simpler than Railway)
- ✅ Same Nginx config, just update DNS names

**If you want separate domains**:
- ✅ No gateway needed
- ✅ Fly Proxy handles routing automatically

### 2. Automatic Service Discovery
- ✅ `service-name.internal` works automatically
- ✅ No manual DNS configuration
- ✅ Works across all apps in org

### 3. Simpler Configuration
- ✅ One `fly.toml` per service
- ✅ No `railway.json` needed
- ✅ Built-in health checks

### 4. Built-in Databases
- ✅ Fly Postgres - automatic connection
- ✅ Fly Redis - automatic connection
- ✅ No manual database setup

## Migration Checklist

- [ ] Create Fly apps for each service
- [ ] Create `fly.toml` for each service
- [ ] Create Fly Postgres database
- [ ] Create Fly Redis instance
- [ ] Update environment variables (use `fly secrets`)
- [ ] Update service URLs (`.railway.internal` → `.internal`)
- [ ] **Keep Nginx gateway** (if using path-based routing) OR use separate domains
- [ ] Update gateway Nginx config (`.railway.internal` → `.internal`)
- [ ] Deploy services
- [ ] Configure domains
- [ ] Test service discovery

## Estimated Migration Time

- **Setup**: 1-2 hours (create apps, databases, configs)
- **Configuration**: 2-3 hours (env vars, URLs, testing)
- **Deployment**: 1-2 hours (deploy all services)
- **Testing**: 1-2 hours (verify everything works)
- **Total**: 5-9 hours

## Benefits

1. ✅ **No Gateway**: Fly Proxy handles routing
2. ✅ **Automatic Service Discovery**: No manual DNS
3. ✅ **Simpler Config**: One file per service
4. ✅ **Built-in Databases**: Auto-connection
5. ✅ **Better Networking**: Automatic private networking

## The Real Problem: OIDC Callback Routing

**You're right!** If we keep the gateway with path-based routing, we still have the same OIDC callback routing problem:
- Gateway receives `/api/v1.0/callback/` - which backend?
- Still need referer/cookie-based routing or backend code changes

## Fly.io Solutions That Actually Solve This

### Option 1: Separate Domains (Eliminates Gateway Entirely!)

**Each app gets its own domain**:
- `home.yourdomain.com` → Hello World frontend
- `drive.yourdomain.com` → Drive frontend + backend
- `docs.yourdomain.com` → Docs frontend + backend
- `auth.yourdomain.com` → Keycloak

**Benefits**:
- ✅ **No gateway needed** - Fly Proxy handles routing
- ✅ **No OIDC callback routing problem** - each app has its own domain
- ✅ **Simpler architecture** - each app is independent
- ✅ **Automatic service discovery** - backend/frontend in same app communicate via `.internal`

**Structure**:
```
drive.yourdomain.com
├── Frontend (Next.js)
├── Backend (Django) - /api/v1.0/
└── Worker (Celery)

docs.yourdomain.com
├── Frontend (Next.js)
├── Backend (Django) - /api/v1.0/
├── Worker (Celery)
└── Y-Provider (WebSocket)
```

**OIDC Callbacks**:
- Drive: `drive.yourdomain.com/api/v1.0/callback/` → Always routes to Drive backend ✅
- Docs: `docs.yourdomain.com/api/v1.0/callback/` → Always routes to Docs backend ✅
- **No routing ambiguity!**

---

### Option 2: Single App with Multiple Services (Fly.io Multi-Machine)

**One Fly app, multiple machines**:
```toml
# lasuite/fly.toml
app = "lasuite"

[[services]]
  [[services.ports]]
    handlers = ["http"]
    port = 80

# Multiple machines in same app
# Machine 1: gateway (Nginx)
# Machine 2: drive-frontend
# Machine 3: drive-backend
# Machine 4: docs-frontend
# Machine 5: docs-backend
# etc.
```

**Benefits**:
- ✅ Single domain with paths
- ✅ Services communicate via `.internal` DNS
- ✅ Still need gateway, but simpler service discovery

**But**: Still has OIDC callback routing problem unless you use prefixed paths!

---

### Option 3: Subdomain with Path-Based Routing (Hybrid)

**Use subdomains for different apps, paths within each**:
- `app.yourdomain.com/` → Home
- `app.yourdomain.com/drive/` → Drive (but backend at `drive-api.yourdomain.com`)
- `app.yourdomain.com/docs/` → Docs (but backend at `docs-api.yourdomain.com`)

**Benefits**:
- ✅ Single domain for frontends
- ✅ Separate domains for backends (no callback routing ambiguity)
- ✅ Still need some routing logic

---

## Recommendation: Option 1 (Separate Domains)

**Why this solves your OIDC problem**:

1. **No Callback Routing Ambiguity**:
   - Drive: `drive.yourdomain.com/api/v1.0/callback/` → Always Drive backend
   - Docs: `docs.yourdomain.com/api/v1.0/callback/` → Always Docs backend
   - No gateway needed to route callbacks!

2. **No Gateway Service**:
   - Fly Proxy handles routing automatically
   - Each app is independent
   - Simpler architecture

3. **No Backend Code Changes Needed**:
   - Backends can use standard `/api/v1.0/callback/`
   - No `OIDC_CALLBACK_PREFIX` needed!
   - Keycloak clients configured with separate domains

4. **Automatic Service Discovery**:
   - Frontend and backend in same app communicate via `.internal`
   - No manual DNS configuration

**Trade-off**: Users navigate between domains (`drive.yourdomain.com` vs `docs.yourdomain.com`)

**But**: This is actually simpler and eliminates all the routing complexity!

---

## Detailed Implementation: Separate Domains Approach

### Architecture Overview

Each app (Drive, Docs) is self-contained with its own domain:
- Frontend serves static files at `/`
- Backend serves API at `/api/v1.0/`
- Worker runs in background (internal only)
- All on the same domain = no routing ambiguity!

### 1. Drive App Configuration

#### `drive-app/fly.toml`

```toml
app = "lasuite-drive"
primary_region = "iad"

[build]
  dockerfile = "Dockerfile"

# Serve both frontend and backend
# Frontend: static Next.js files at /
# Backend: Django API at /api/v1.0/

[[services]]
  internal_port = 8000  # Backend port
  protocol = "tcp"
  
  [[services.ports]]
    handlers = ["http"]
    port = 80
    force_https = true

[env]
  PORT = "8000"
  DJANGO_CONFIGURATION = "Production"
  API_VERSION = "v1.0"  # No prefix needed!
  # OIDC_CALLBACK_PREFIX not needed - domain is unique!
  OIDC_RP_CLIENT_ID = "drive"
  
# Attach databases
# fly postgres attach lasuite-postgres --app lasuite-drive
# fly redis attach lasuite-redis --app lasuite-drive
```

#### Serving Both Frontend and Backend

**Option A: Nginx in Same Container** (Recommended)

```dockerfile
# Dockerfile that serves both
FROM node:20 AS frontend-builder
WORKDIR /app
COPY drive-frontend/ .
RUN npm install && npm run build

FROM python:3.12 AS backend
WORKDIR /app
COPY drive-backend/ .
RUN pip install -r requirements.txt

FROM nginx:alpine
# Copy frontend static files
COPY --from=frontend-builder /app/out /usr/share/nginx/html
# Copy backend (via Gunicorn)
COPY --from=backend /app /backend
# Nginx config that routes:
# / → frontend static files
# /api/v1.0/ → backend (Gunicorn)
COPY nginx.conf /etc/nginx/nginx.conf
```

**Option B: Separate Processes** (Fly.io supports multiple processes)

```toml
# fly.toml
[[services]]
  processes = ["app"]  # Backend process

[processes]
  frontend = "nginx -g 'daemon off;'"
  backend = "gunicorn drive.wsgi:application"
```

**Simplest**: Use Django to serve static files in production, or use Nginx with Gunicorn.

### 2. Docs App Configuration

#### `docs-app/fly.toml`

```toml
app = "lasuite-docs"
primary_region = "iad"

[build]
  dockerfile = "Dockerfile"

[[services]]
  internal_port = 8000  # Backend port
  protocol = "tcp"
  
  [[services.ports]]
    handlers = ["http"]
    port = 80
    force_https = true

[env]
  PORT = "8000"
  DJANGO_CONFIGURATION = "Production"
  API_VERSION = "v1.0"  # No prefix needed!
  OIDC_RP_CLIENT_ID = "docs"
```

### 3. Domain Configuration

```bash
# Assign domains
fly domains add drive.yourdomain.com --app lasuite-drive
fly domains add docs.yourdomain.com --app lasuite-docs
fly domains add auth.yourdomain.com --app keycloak
fly domains add home.yourdomain.com --app frontend
```

### 4. Keycloak Client Configuration

**Drive Client**:
- Client ID: `drive`
- Valid redirect URIs: `https://drive.yourdomain.com/api/v1.0/callback/*`
- Root URL: `https://drive.yourdomain.com`

**Docs Client**:
- Client ID: `docs`
- Valid redirect URIs: `https://docs.yourdomain.com/api/v1.0/callback/*`
- Root URL: `https://docs.yourdomain.com`

**No callback routing ambiguity!** Each domain routes to its own backend automatically.

### 5. Environment Variables

#### Drive App
```bash
fly secrets set --app lasuite-drive \
  DJANGO_SECRET_KEY=xxx \
  OIDC_RP_CLIENT_SECRET=xxx \
  DATABASE_URL=postgres://... \
  REDIS_URL=redis://...
```

#### Docs App
```bash
fly secrets set --app lasuite-docs \
  DJANGO_SECRET_KEY=xxx \
  OIDC_RP_CLIENT_SECRET=xxx \
  DATABASE_URL=postgres://... \
  REDIS_URL=redis://...
```

### 6. Frontend-to-Backend Communication

Since frontend and backend are on the same domain:

```typescript
// Frontend code
const API_BASE = "/api/v1.0/";  // Same domain, no CORS issues!

// Or use environment variable
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1.0/";
```

**No CORS configuration needed!** Same domain = same origin.

### 7. Worker Services

Workers run in separate apps (internal only):

```toml
# drive-worker/fly.toml
app = "lasuite-drive-worker"

[build]
  dockerfile = "Dockerfile"

# No public ports - internal only
# Communicates with backend via .internal DNS
```

### 8. Deployment Steps

```bash
# 1. Create apps
fly apps create lasuite-drive
fly apps create lasuite-docs
fly apps create lasuite-drive-worker
fly apps create lasuite-docs-worker
fly apps create keycloak
fly apps create frontend

# 2. Create databases
fly postgres create --name lasuite-postgres
fly redis create --name lasuite-redis

# 3. Attach databases
fly postgres attach lasuite-postgres --app lasuite-drive
fly postgres attach lasuite-postgres --app lasuite-docs
fly redis attach lasuite-redis --app lasuite-drive
fly redis attach lasuite-redis --app lasuite-docs

# 4. Configure domains
fly domains add drive.yourdomain.com --app lasuite-drive
fly domains add docs.yourdomain.com --app lasuite-docs

# 5. Set secrets
fly secrets set --app lasuite-drive OIDC_RP_CLIENT_SECRET=xxx
fly secrets set --app lasuite-docs OIDC_RP_CLIENT_SECRET=xxx

# 6. Deploy
fly deploy --app lasuite-drive
fly deploy --app lasuite-docs
```

### 9. Benefits Summary

✅ **No Gateway**: Each app is independent
✅ **No OIDC Routing Problem**: Each domain routes to its own backend
✅ **No Backend Code Changes**: Standard `/api/v1.0/callback/` works
✅ **No CORS Issues**: Frontend and backend on same domain
✅ **Simpler Architecture**: Each app is self-contained
✅ **Automatic Service Discovery**: `.internal` DNS works automatically

### 10. Migration from Railway

**Changes needed**:
1. Create separate Fly apps for Drive and Docs
2. Configure domains (separate domains instead of paths)
3. Update Keycloak client redirect URIs (use domains instead of paths)
4. Remove gateway service (no longer needed)
5. Update frontend API base URLs (use relative paths `/api/v1.0/`)
6. Remove `OIDC_CALLBACK_PREFIX` from backend (not needed!)

**What stays the same**:
- Backend code (no changes needed!)
- Frontend code (just update API base URL)
- Database structure
- Worker configuration

## Summary

**You're absolutely right** - keeping the gateway with path-based routing doesn't solve the OIDC callback problem.

**Fly.io's real advantage**: You can use **separate domains** which eliminates:
- ❌ Gateway service
- ❌ OIDC callback routing problem
- ❌ Backend code changes for callback prefixes
- ❌ Complex Nginx routing logic

**The solution**: Use separate domains on Fly.io (`drive.yourdomain.com`, `docs.yourdomain.com`) and let Fly Proxy handle routing automatically. This is simpler than the gateway approach!

