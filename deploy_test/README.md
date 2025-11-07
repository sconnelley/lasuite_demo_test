# Railway Test Deployment

A simplified test deployment to validate Railway's deployment process before deploying the full La Suite application.

## Architecture

```
Railway Project
├── Gateway (Nginx)          - Public entry point (port 80)
│   ├── Proxies to Frontend (/)
│   ├── Proxies to Keycloak (/auth)
│   ├── Proxies to Drive Frontend (/drive)
│   ├── Proxies to Drive API (/api/v1.0/, /api/drive/)
│   ├── Proxies to Docs Frontend (/docs)
│   ├── Proxies to Docs API (/api/v1.0/documents, /api/v1.0/templates)
│   └── Proxies to Docs Y-Provider (/collaboration)
├── Frontend (Node.js)       - Hello World app (port 3000)
├── Keycloak (OIDC)         - Authentication service (port 8080)
├── PostgreSQL (Managed)     - Database service (testdb + keycloak + drive + impress)
├── Redis (Managed)          - Cache & task queue (DB 0 for Drive, DB 1 for Docs)
├── Drive Backend (Django)   - Drive API service (port 8000)
├── Drive Frontend (Next.js) - Drive static frontend (port 8080)
├── Drive Worker (Celery)    - Background task processing
├── Docs Backend (Django)    - Docs API service (port 8000)
├── Docs Frontend (Next.js)  - Docs static frontend (port 8080)
├── Docs Worker (Celery)     - Background task processing
└── Docs Y-Provider (Node.js) - WebSocket collaboration server (port 4444)
```

## Services

### 1. Gateway (Nginx)
- **Purpose**: Reverse proxy and public entry point
- **Port**: 80 (public)
- **Routes**:
  - `/` → Frontend service
  - `/api/` → Frontend API endpoints
  - `/auth/` → Keycloak authentication
  - `/health` → Gateway health check

### 2. Frontend (Node.js + Express)
- **Purpose**: Simple Hello World application
- **Port**: 3000 (internal)
- **Endpoints**:
  - `GET /` - HTML page with deployment info
  - `GET /health` - Health check (JSON)
  - `GET /api/info` - Service information (JSON)

### 3. Keycloak (OIDC Provider)
- **Purpose**: Authentication and authorization service
- **Port**: 8080 (internal)
- **Admin Console**: `https://gateway-production-0504.up.railway.app/auth/admin`
- **Features**:
  - OpenID Connect authentication
  - User management
  - Realm and client configuration
  - **Single Sign-On (SSO)**: Drive and Docs share the same Keycloak client (`lasuite`) since they use the same callback path (`/api/v1.0/callback/*`). Users authenticate once and can access both apps without logging in again.

### 4. PostgreSQL
- **Purpose**: Database service
- **Recommendation**: Use Railway's managed PostgreSQL
- **Port**: 5432 (internal)
- **Databases**: `testdb` (frontend), `keycloak` (Keycloak), `drive` (Drive), `impress` (Docs)

### 5. Redis (Required for Drive and Docs)
- **Purpose**: Cache and task queue
- **Recommendation**: Use Railway's managed Redis or deploy separately
- **Port**: 6379 (internal)
- **Databases**: `0` (Drive backend/worker), `1` (Docs backend/worker)

### 6. Drive Backend (Django)
- **Purpose**: Drive API service
- **Port**: 8000 (internal)
- **Framework**: Django with Gunicorn
- **Database**: PostgreSQL `drive` database
- **Features**: File management API, OIDC authentication

### 7. Drive Frontend (Next.js)
- **Purpose**: Drive web application
- **Port**: 8080 (internal)
- **Framework**: Next.js static export served by Nginx
- **Access**: `https://gateway-domain/drive/`

### 8. Drive Worker (Celery)
- **Purpose**: Background task processing
- **Framework**: Celery with beat scheduler
- **Tasks**: File processing, cleanup, scheduled jobs

### 9. Docs Backend (Django)
- **Purpose**: Docs API service
- **Port**: 8000 (internal)
- **Framework**: Django with Gunicorn
- **Database**: PostgreSQL `impress` database
- **Features**: Document management API, OIDC authentication

### 10. Docs Frontend (Next.js)
- **Purpose**: Docs web application
- **Port**: 8080 (internal)
- **Framework**: Next.js static export served by Nginx
- **Access**: `https://gateway-domain/docs/`

### 11. Docs Worker (Celery)
- **Purpose**: Background task processing
- **Framework**: Celery with beat scheduler
- **Tasks**: Document processing, cleanup, scheduled jobs

### 12. Docs Y-Provider (Node.js)
- **Purpose**: Real-time collaboration WebSocket server
- **Port**: 4444 (internal)
- **Framework**: Node.js/Express with Yjs and HocusPocus
- **Access**: `https://gateway-domain/collaboration/`
- **Features**: Real-time document editing, WebSocket connections

## Deployment to Railway

### Option 1: Using Railway Dashboard (Recommended)

1. **Create New Project**:
   ```bash
   railway login
   railway init
   ```

2. **Deploy Each Service**:
   
   **Gateway Service**:
   - In Railway dashboard, click "New" → "Empty Service"
   - Name it "gateway"
   - Connect to your Git repository
   - Set root directory: `deploy_test/gateway`
   - Railway will detect `railway.json` and deploy automatically
   - **Make this service public** (generate domain)

   **Frontend Service**:
   - Click "New" → "Empty Service"
   - Name it "frontend"
   - Connect to your Git repository
   - Set root directory: `deploy_test/frontend`
   - Railway will detect `railway.json` and deploy automatically
   - Keep this service private (internal only)

   **PostgreSQL**:
   - Click "New" → "Database" → "Add PostgreSQL"
   - Railway provisions and manages it automatically
   - Connection string available as `DATABASE_URL`

3. **Configure Service Dependencies**:
   - Gateway depends on Frontend
   - Frontend can optionally use PostgreSQL

4. **Set Environment Variables** (if needed):
   - `PORT=3000` (Frontend - optional, defaults to 3000)
   - `DATABASE_URL` (Auto-provided by Railway for PostgreSQL)

### Option 2: Using Railway CLI

```bash
# Navigate to deploy_test directory
cd deploy_test

# Login to Railway
railway login

# Create new project
railway init

# Link services
railway link

# Deploy gateway
cd gateway
railway up

# Deploy frontend
cd ../frontend
railway up

# Add PostgreSQL database via dashboard
# (CLI doesn't support database provisioning)
```

### Option 3: Using railway.json in Root

Create a `railway.toml` in the root to define all services:

```toml
[build]
builder = "DOCKERFILE"

[deploy]
startCommand = "echo 'Use service-specific railway.json'"
```

## Testing Locally

### Using Docker Compose

Create a `docker-compose.yml` in this directory:

```yaml
version: '3.8'

services:
  gateway:
    build: ./gateway
    ports:
      - "8080:80"
    depends_on:
      - frontend

  frontend:
    build: ./frontend
    environment:
      - PORT=3000
      - DATABASE_URL=postgresql://testuser:testpass@postgres:5432/testdb
    depends_on:
      - postgres

  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: testuser
      POSTGRES_PASSWORD: testpass
      POSTGRES_DB: testdb
    volumes:
      - postgres-data:/var/lib/postgresql/data

volumes:
  postgres-data:
```

Then run:

```bash
docker-compose up --build
```

Access at: http://localhost:8080

## Verification Steps

After deployment, verify each component:

### 1. Check Gateway
```bash
# Test gateway health
curl https://gateway-production-0504.up.railway.app/health

# Should return: "Gateway healthy"
```

### 2. Check Frontend
```bash
# Test frontend through gateway
curl https://gateway-production-0504.up.railway.app/

# Should return HTML page

# Test API endpoint
curl https://gateway-production-0504.up.railway.app/api/info

# Should return JSON with service info
```

### 3. Check PostgreSQL
```bash
# From Railway dashboard, check PostgreSQL service logs
# Or test connection from frontend logs
```

### 4. Browser Test
Open your Railway domain in a browser: **https://gateway-production-0504.up.railway.app**

You should see:
- Beautiful Hello World page
- Service information
- Database connection status
- Current timestamp

## Expected Results

✅ **Gateway Service**:
- Status: Running
- Public URL: `https://gateway-production-0504.up.railway.app`
- Health check: Responding

✅ **Frontend Service**:
- Status: Running
- Internal URL: `http://frontend:3000`
- Accessible via gateway

✅ **PostgreSQL**:
- Status: Running
- Connection string available
- Accessible from frontend

## Troubleshooting

**See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for detailed debugging guide.**

### Gateway Shows 502 Bad Gateway
- Check that frontend service is running
- Verify service name in nginx.conf matches Railway service name
- Check frontend logs for errors

### Gateway Fails After Setting Public Domain
- Railway assigns dynamic PORT - the start.sh script handles this
- Redeploy gateway service: `railway up --service gateway`
- Check logs: `railway logs --service gateway`

### Frontend Won't Start
- Check logs: `railway logs --service frontend`
- Verify all dependencies installed
- Check Dockerfile build process

### Can't Connect to Database
- Verify PostgreSQL service is running
- Check `DATABASE_URL` environment variable is set
- Ensure frontend service has database reference

### Service Not Found
- Verify `railway.json` exists in service directory
- Check Railway dashboard for service status
- Ensure root directory is set correctly

## File Structure

```
deploy_test/
├── README.md                 # This file
├── QUICK_START.md            # Quick deployment guide
├── gateway/                  # Nginx reverse proxy
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── start.sh
│   └── railway.json
├── frontend/                 # Node.js Hello World app
│   ├── Dockerfile
│   ├── package.json
│   ├── server.js
│   └── railway.json
├── keycloak/                 # Keycloak OIDC provider
│   ├── Dockerfile
│   ├── railway.json
│   └── README.md
├── postgres/                 # PostgreSQL placeholder
│   ├── README.md
│   └── railway.json
├── drive/                    # Drive documentation
│   └── README.md
├── drive-backend/            # Drive Django backend
│   ├── Dockerfile
│   ├── railway.json
│   ├── start.sh
│   └── .env.example
├── drive-frontend/           # Drive Next.js frontend
│   ├── Dockerfile
│   └── railway.json
└── drive-worker/             # Drive Celery worker
    ├── Dockerfile
    ├── railway.json
    └── start.sh
```

## Next Steps

Once this test deployment works:

1. ✅ Verify all services communicate correctly
2. ✅ Test Railway's auto-deployment on git push
3. ✅ Test environment variable management
4. ✅ Test service scaling (optional)
5. ✅ Review logs and monitoring
6. ✅ Proceed with full La Suite deployment

## Differences from Full Deployment

This test deployment is simplified:

| Feature | Test | Full La Suite |
|---------|------|---------------|
| Services | 3-6 | 11 |
| Frontend | Node.js | Next.js (Drive + Docs) |
| Backend | None (or Drive) | Django (Drive + Docs) |
| Workers | None (or Drive) | Celery (Drive + Docs) |
| Auth | Optional (Keycloak) | Keycloak OIDC |
| Collaboration | None | Y-Provider (Docs) |
| Storage | None (or MinIO) | S3 + PostgreSQL |

## Cleanup

To remove the test deployment:

```bash
# Via Railway CLI
railway down

# Or via Railway Dashboard
# Delete the project
```

## Cost Estimate

This test deployment should cost:
- **Hobby Plan**: Free (within $5 credit)
- **Pro Plan**: ~$5-10/month
  - Gateway: ~$2/month
  - Frontend: ~$2/month
  - PostgreSQL: ~$5/month

## Support

If you encounter issues:
1. Check Railway logs: `railway logs`
2. Review Railway documentation: https://docs.railway.app
3. Check Railway status: https://status.railway.app
4. Railway Discord: https://discord.gg/railway

---

**Status**: Ready for deployment
**Purpose**: Test Railway deployment process
**Next**: Deploy full La Suite application

