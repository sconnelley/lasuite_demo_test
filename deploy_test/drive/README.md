# Drive Application - Deploy Test

Drive application integration for the deploy_test environment.

## Overview

The Drive application consists of three services:
- **drive-backend**: Django API service (Gunicorn)
- **drive-frontend**: Next.js static frontend (served by Nginx)
- **drive-worker**: Celery worker for background tasks

## Architecture

```
Gateway (Nginx)
├── /drive/ → drive-frontend (port 8080)
└── /api/drive/ → drive-backend (port 8000)

drive-backend
├── PostgreSQL (drive database)
├── Redis (database 0)
└── S3 Storage (external)

drive-worker
├── PostgreSQL (drive database)
├── Redis (database 0)
└── S3 Storage (external)
```

## Railway Deployment

### Prerequisites

1. **Drive Repository**: The Drive repository must be accessible for building Docker images. Railway will need access to clone the repository or you can set the build context accordingly.

2. **PostgreSQL Database**: Create a `drive` database in your Railway PostgreSQL service.

3. **Redis Service**: Ensure Redis is running (can use Railway's managed Redis or a separate service).

4. **S3 Storage**: Configure external S3-compatible storage (AWS S3, MinIO, etc.).

5. **Keycloak Client**: Create and configure the Drive OIDC client in Keycloak.

### Step 1: Create Drive Database

In Railway PostgreSQL service:
1. Open the PostgreSQL service
2. Go to "Connect" tab
3. Use Railway CLI or SQL client to create database:
   ```sql
   CREATE DATABASE drive;
   ```

Alternatively, if using Railway's managed PostgreSQL, you may need to use a migration script or create the database via a one-off command.

### Step 2: Deploy Drive Backend

1. **Create Service**:
   - In Railway dashboard, click "New" → "Empty Service"
   - Name it: `drive-backend`
   - Connect to your Git repository
   - Set root directory: `deploy_test/drive-backend`

2. **Configure Build Context** (IMPORTANT):
   - Railway needs access to the Drive repository for building
   - **Option A**: If Drive repo is in the same repository:
     - Set build context: `../drive` (relative to `deploy_test/drive-backend`)
   - **Option B**: If Drive repo is cloned separately:
     - You may need to adjust the Dockerfile or use a build script
   - **Option C**: Use Railway's build args to specify Drive repo location

3. **Set Environment Variables**:
   See `drive-backend/.env.example` for complete list. Key variables:
   ```bash
   DJANGO_CONFIGURATION=Production
   DJANGO_SECRET_KEY=<generate-secure-key>
   ALLOWED_HOSTS=gateway-production-0504.up.railway.app
   DATABASE_URL=postgresql://user:pass@postgres.railway.internal:5432/drive
   REDIS_URL=redis://redis.railway.internal:6379/0
   CELERY_BROKER_URL=redis://redis.railway.internal:6379/0
   AWS_S3_ENDPOINT_URL=<your-s3-endpoint>
   AWS_S3_ACCESS_KEY_ID=<your-access-key>
   AWS_S3_SECRET_ACCESS_KEY=<your-secret-key>
   AWS_STORAGE_BUCKET_NAME=drive-media-storage
   OIDC_RP_CLIENT_ID=drive
   OIDC_RP_CLIENT_SECRET=<from-keycloak>
   # ... (see .env.example for full OIDC configuration)
   ```

4. **Deploy**:
   - Railway will detect `railway.json` and deploy automatically
   - Backend will run migrations on startup via `start.sh`

### Step 3: Deploy Drive Frontend

1. **Create Service**:
   - Click "New" → "Empty Service"
   - Name it: `drive-frontend`
   - Connect to your Git repository
   - Set root directory: `deploy_test/drive-frontend`

2. **Configure Build Context**:
   - Same as backend - needs access to Drive repository
   - Build context: `../drive` (relative to `deploy_test/drive-frontend`)

3. **Set Build Args**:
   - In `railway.json`, the `API_ORIGIN` build arg is already configured
   - Update if your gateway domain differs

4. **Set Environment Variables**:
   ```bash
   NEXT_PUBLIC_API_BASE_PATH=/api/drive
   NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app
   ```

5. **Deploy**:
   - Railway will build the static Next.js export and serve via Nginx

### Step 4: Deploy Drive Worker

1. **Create Service**:
   - Click "New" → "Empty Service"
   - Name it: `drive-worker`
   - Connect to your Git repository
   - Set root directory: `deploy_test/drive-worker`

2. **Configure Build Context**:
   - Same as backend - uses the same Dockerfile
   - Build context: `../drive` (relative to `deploy_test/drive-worker`)

3. **Set Environment Variables**:
   - Same as backend (except OIDC/web-specific ones)
   - See `drive-worker/.env.example` for complete list

4. **Deploy**:
   - Railway will deploy the worker service

### Step 5: Update Gateway

After all Drive services are deployed, redeploy the gateway to pick up the new nginx configuration:

```bash
cd gateway
railway up
cd ..
```

Or redeploy via Railway dashboard.

### Step 6: Configure Keycloak Client

1. **Access Keycloak Admin Console**:
   - Go to `https://gateway-production-0504.up.railway.app/auth/admin`
   - Login with admin credentials

2. **Create/Select Realm**:
   - Select or create the `lasuite` realm

3. **Create Drive Client**:
   - Go to "Clients" → "Create client"
   - **Client type**: OpenID Connect
   - **Client ID**: `drive`
   - **Client authentication**: ON
   - **Standard flow**: ON
   - **Direct access grants**: OFF

4. **Configure Login Settings**:
   - **Root URL**: `https://gateway-production-0504.up.railway.app/drive`
   - **Home URL**: `https://gateway-production-0504.up.railway.app/drive`
   - **Valid redirect URIs**: 
     ```
     https://gateway-production-0504.up.railway.app/api/drive/oidc/callback/*
     ```
   - **Valid post logout redirect URIs**:
     ```
     https://gateway-production-0504.up.railway.app/drive/*
     ```
   - **Web origins**: 
     ```
     https://gateway-production-0504.up.railway.app
     ```

5. **Get Client Secret**:
   - Go to "Credentials" tab
   - Copy the "Client secret" value
   - Set `OIDC_RP_CLIENT_SECRET` in drive-backend environment variables

## Environment Variables

### Backend (drive-backend)

See `drive-backend/.env.example` for complete documentation.

**Required**:
- Django configuration (SECRET_KEY, ALLOWED_HOSTS, etc.)
- Database URL
- Redis URL
- S3 storage credentials
- OIDC configuration (Keycloak endpoints)

**Optional**:
- Email configuration
- Logging configuration
- Feature flags

### Frontend (drive-frontend)

- `NEXT_PUBLIC_API_BASE_PATH=/api/drive`
- `NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app`

### Worker (drive-worker)

Same as backend, excluding web-specific variables (OIDC, CORS, etc.).

## S3 Storage Setup

Drive requires S3-compatible storage for file uploads. Configure one of:

- **AWS S3**: Use AWS credentials and endpoint
- **MinIO**: Self-hosted S3-compatible storage
- **Other S3-compatible services**: Backblaze B2, DigitalOcean Spaces, etc.

**Required Configuration**:
- Endpoint URL
- Access key ID
- Secret access key
- Region name
- Bucket name: `drive-media-storage`

**Bucket Setup**:
- Create bucket: `drive-media-storage`
- Enable versioning (recommended)
- Configure CORS if needed for direct uploads

## Verification

After deployment:

1. **Check Backend Health**:
   ```bash
   curl https://gateway-production-0504.up.railway.app/api/drive/
   ```

2. **Check Frontend**:
   ```bash
   curl https://gateway-production-0504.up.railway.app/drive/
   ```
   Should return HTML for the Drive application.

3. **Check Worker Logs**:
   ```bash
   railway logs --service drive-worker
   ```
   Should show Celery worker running.

4. **Browser Test**:
   - Open: `https://gateway-production-0504.up.railway.app/drive/`
   - Should load Drive frontend
   - Login should redirect to Keycloak

## Troubleshooting

### Backend Won't Start

- Check database connection: Verify `DATABASE_URL` and ensure `drive` database exists
- Check migrations: Look for migration errors in logs
- Verify Redis connection: Check `REDIS_URL`
- Check S3 credentials: Verify S3 endpoint and credentials

### Frontend 404 Errors

- Verify gateway nginx config includes `/drive/` location
- Check that drive-frontend service is running
- Verify `API_ORIGIN` build arg matches gateway domain

### OIDC Authentication Fails

- Verify Keycloak client is configured correctly
- Check `OIDC_RP_CLIENT_SECRET` matches Keycloak client secret
- Verify OIDC endpoint URLs are correct
- Check Keycloak realm is `lasuite` (or update endpoints)

### File Uploads Fail

- Verify S3 credentials and endpoint
- Check bucket exists: `drive-media-storage`
- Verify bucket permissions allow uploads
- Check nginx `client_max_body_size` (set to 5G in gateway config)

### Worker Not Processing Tasks

- Check Redis connection
- Verify Celery broker URL
- Check worker logs for errors
- Ensure backend service is running (worker depends on backend)

## Local Testing

For local testing with Docker Compose:

```bash
cd deploy_test
docker-compose up --build
```

This will:
- Build all Drive services from `../drive` directory
- Start PostgreSQL with `drive` database
- Start Redis
- Start MinIO for local S3 testing
- Start Drive backend, frontend, and worker

Access:
- Gateway: http://localhost:8080
- Drive: http://localhost:8080/drive/
- MinIO Console: http://localhost:9001

## Notes

- Drive frontend is a static Next.js export (no Node.js runtime)
- Backend runs on port 8000 internally (exposed via gateway)
- Frontend Nginx runs on port 8080 internally (exposed via gateway)
- Worker has no exposed ports (background service)
- File uploads limited to 5GB (configurable via `ITEM_FILE_MAX_SIZE`)
- S3 storage must be configured externally
- All services use Railway's private networking (`.railway.internal` DNS)

