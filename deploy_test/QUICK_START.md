# Quick Start - Railway Test Deployment

Get your test deployment running in under 10 minutes.

## Prerequisites

- Railway account (sign up at https://railway.app)
- **Railway Hobby plan or higher** (minimum 2GB RAM required for Keycloak)
- Railway CLI installed: `npm install -g @railway/cli`
- Git repository with this code

## 5-Minute Railway Deployment

### Step 1: Login to Railway

```bash
railway login
```

### Step 2: Create Project

```bash
cd deploy_test
railway init
```

When prompted, create a new project and name it something like "la-suite-test".

### Step 3: Deploy Services

Railway will automatically detect the `railway.json` files in each service directory.

**Deploy Gateway** (make this public):
```bash
railway add -s gateway
cd gateway
railway up
cd ..
```

**Deploy Frontend**:
```bash
railway add -s frontend
cd frontend
railway up
cd ..
```

### Step 4: Add PostgreSQL

In Railway dashboard:
1. Click "New" → "Database" → "Add PostgreSQL"
2. Wait for provisioning (~30 seconds)
3. Create keycloak database:
   ```bash
   railway ssh -s Postgres
   psql -c "CREATE DATABASE keycloak;"
   exit
   ```

### Step 5: Deploy Keycloak (Optional)

**Create the service** (if not already created):
```bash
railway add -s keycloak
```

**Deploy the service**:
```bash
cd keycloak
railway up
cd ..
```

Set environment variables in Railway dashboard for keycloak service:
- `KC_DB=postgres`
- `KC_DB_URL_HOST=postgres.railway.internal`
- `KC_DB_URL_DATABASE=keycloak`
- `KC_DB_USERNAME=<postgres-username>`
- `KC_DB_PASSWORD=<postgres-password>`
- `KEYCLOAK_ADMIN=admin`
- `KEYCLOAK_ADMIN_PASSWORD=<secure-password>`
- `KC_HOSTNAME=https://gateway-production-0504.up.railway.app/auth`
- `KC_PROXY_HEADERS=xforwarded`
- `KC_HTTP_ENABLED=true`
- `JAVA_OPTS_KC_HEAP=-XX:MaxRAMPercentage=40.0 -XX:MinRAMPercentage=30.0 -XX:InitialRAMPercentage=20.0`

Wait for Keycloak to finish starting, then redeploy gateway:
```bash
cd gateway
railway up
cd ..
```

### Step 6: Deploy Drive Application (Optional)

**Note**: Drive requires access to the Drive repository for building Docker images. Ensure the Drive repository is accessible.

**6a. Create Drive Database**

In Railway PostgreSQL service, create the `drive` database:
```bash
railway ssh -s Postgres
psql -c "CREATE DATABASE drive;"
exit
```

**6b. Deploy Drive Backend**

**Create the service** (if not already created):
```bash
railway add -s drive-backend
```

**Deploy the service**:
```bash
cd drive-backend
railway up
cd ..
```

**Important**: The Dockerfile clones the Drive repo automatically during build, so no manual build context setup is needed.

Set environment variables in Railway dashboard for `drive-backend` service:
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<generate-secure-key>`
- `DJANGO_SETTINGS_MODULE=drive.settings`
- `DJANGO_ALLOWED_HOSTS=gateway-production-0504.up.railway.app` (Note: Use `DJANGO_` prefix for django-configurations)
- `CSRF_TRUSTED_ORIGINS=https://gateway-production-0504.up.railway.app`
- `CORS_ALLOWED_ORIGINS=https://gateway-production-0504.up.railway.app`
- `DATABASE_URL=postgresql://<user>:<pass>@postgres.railway.internal:5432/drive`
  
  **Example**: If your PostgreSQL service has `postgresql://postgres:PASSWORD@postgres.railway.internal:5432/railway`, change the database name from `railway` to `drive`:
  ```
  postgresql://postgres:PASSWORD@postgres.railway.internal:5432/drive
  ```
- `REDIS_URL=redis://default:PASSWORD@redis.railway.internal:6379/0` (use Railway's provided Redis connection string which includes authentication - format: `redis://default:PASSWORD@redis.railway.internal:6379/0`. Note: DB 0, Docs uses DB 1)
- `CELERY_BROKER_URL=redis://default:PASSWORD@redis.railway.internal:6379/0` (must match REDIS_URL format - use the same connection string with authentication)
  
  **Note**: Railway's managed Redis requires authentication. Use the connection string provided in the Redis service variables (it will include the password). The format is: `redis://default:PASSWORD@redis.railway.internal:6379/0`. The `/0` at the end specifies database 0 (Drive uses DB 0, Docs uses DB 1).
- `AWS_S3_ENDPOINT_URL=<your-s3-endpoint>`
- `AWS_S3_ACCESS_KEY_ID=<your-access-key>`
- `AWS_S3_SECRET_ACCESS_KEY=<your-secret-key>`
- `AWS_STORAGE_BUCKET_NAME=drive-media-storage`
- `OIDC_RP_CLIENT_ID=lasuite` (or `drive` - shared client for both apps)
- `OIDC_RP_CLIENT_SECRET=<from-keycloak>` (get after Step 6e, same secret for both apps)
- `OIDC_OP_JWKS_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/certs`
- `OIDC_OP_AUTHORIZATION_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/auth`
- `OIDC_OP_TOKEN_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/token`
- `OIDC_OP_USER_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/userinfo`
- `OIDC_OP_LOGOUT_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/logout`
- `LOGIN_REDIRECT_URL=https://gateway-production-0504.up.railway.app/drive/`
- `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (redirects to root after logout)

**Email Configuration** (Required for file/folder invitations and notifications):

**Recommended: Resend** (simplest setup, free tier: 100 emails/day):
- `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`
- `DJANGO_EMAIL_HOST=smtp.resend.com`
- `DJANGO_EMAIL_PORT=587`
- `DJANGO_EMAIL_HOST_USER=resend`
- `DJANGO_EMAIL_HOST_PASSWORD=<your-resend-smtp-api-key>` (get from https://resend.com → SMTP → Create SMTP API Key)
- `DJANGO_EMAIL_USE_TLS=True`
- `DJANGO_EMAIL_USE_SSL=False`
- `DJANGO_EMAIL_FROM=noreply@yourdomain.com` (must verify domain with Resend)
- `DJANGO_EMAIL_BRAND_NAME=LaSuite Drive` (Optional)

**Alternative: SendGrid** (free tier: 100 emails/day):
- `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`
- `DJANGO_EMAIL_HOST=smtp.sendgrid.net`
- `DJANGO_EMAIL_PORT=587`
- `DJANGO_EMAIL_HOST_USER=apikey`
- `DJANGO_EMAIL_HOST_PASSWORD=<your-sendgrid-api-key>` (get from SendGrid → Settings → API Keys)
- `DJANGO_EMAIL_USE_TLS=True`
- `DJANGO_EMAIL_USE_SSL=False`
- `DJANGO_EMAIL_FROM=noreply@yourdomain.com` (must verify sender in SendGrid)
- `DJANGO_EMAIL_BRAND_NAME=LaSuite Drive` (Optional)

**For development/testing** (emails print to logs, no SMTP needed):
- `DJANGO_EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend` (no other email settings needed)

See `drive-backend/.env.example` for complete list.

**Note**: The Dockerfile automatically runs migrations on startup. If you encounter "relation does not exist" errors or need to run migrations manually:

```bash
railway ssh -s drive-backend
python manage.py migrate --noinput
exit
```

**6c. Deploy Drive Frontend**

**Create the service** (if not already created):
```bash
railway add -s drive-frontend
```

**Deploy the service**:
```bash
cd drive-frontend
railway up
cd ..
```

Update build args in Railway dashboard if gateway domain differs from `gateway-production-0504.up.railway.app`.

Set environment variables:
- `NEXT_PUBLIC_API_BASE_PATH=/api/drive`
- `NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app`

**6d. Deploy Drive Worker**

**Create the service** (if not already created):
```bash
railway add -s drive-worker
```

**Deploy the service**:
```bash
cd drive-worker
railway up
cd ..
```

Set environment variables (same as backend, excluding OIDC/web-specific ones):
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<same-as-backend>`
- `DATABASE_URL=postgresql://<user>:<pass>@postgres.railway.internal:5432/drive`
- `REDIS_URL=redis://redis.railway.internal:6379/0`
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/0`
- `AWS_S3_*` (same as backend)

**6e. Configure Keycloak Client for La Suite (Shared Client)**

**Note**: Both Drive and Docs use a single shared Keycloak client for single sign-on (SSO). Users authenticate once and can access both Drive and Docs without logging in again. With the new API_VERSION approach, each app has its own prefixed callback path (`/api/drive/v1.0/callback/*` and `/api/docs/v1.0/callback/*`), but they share the same Keycloak client.

1. Access Keycloak admin: `https://gateway-production-0504.up.railway.app/auth/admin`
2. Select `lasuite` realm (or create it)
3. Go to "Clients" → "Create client" (or edit existing `lasuite` client)
4. **Client ID**: `lasuite`
5. **Client authentication**: ON
6. **Standard flow**: ON
7. **Login Settings**:
   - **Root URL**: `https://gateway-production-0504.up.railway.app` (MUST be the base domain, NOT `/drive` or `/docs`)
   - **Admin URL**: `https://gateway-production-0504.up.railway.app` (should match Root URL - used for server-to-server operations like back-channel logout)
   - **Valid redirect URIs**: 
     ```
     https://gateway-production-0504.up.railway.app/api/drive/v1.0/callback/*
     https://gateway-production-0504.up.railway.app/api/docs/v1.0/callback/*
     ```
   - **Valid post logout redirect URIs**:
     ```
     https://gateway-production-0504.up.railway.app/
     https://gateway-production-0504.up.railway.app/api/drive/v1.0/logout-callback/*
     https://gateway-production-0504.up.railway.app/api/docs/v1.0/logout-callback/*
     ```
     
     **Note**: 
     - The root URL (`https://gateway-production-0504.up.railway.app/`) is the final destination after logout - all logouts redirect here.
     - The logout callback URLs (`/api/drive/v1.0/logout-callback/*` and `/api/docs/v1.0/logout-callback/*`) must be included, as these are the intermediate URLs that Keycloak redirects to during the logout flow. The wildcard `*` allows any query parameters.
   - **Web origins**: `https://gateway-production-0504.up.railway.app`
   
   **Important**: 
   - The **Root URL** must be the base domain (without `/drive` or `/docs`). If it's set to `/drive`, both Drive and Docs will fail to authenticate properly.
   - The **Admin URL** should match the Root URL and is used by Keycloak for server-to-server operations (back-channel logout, etc.). Set it to the same base domain.
8. Go to "Credentials" tab and copy the client secret
9. Update `OIDC_RP_CLIENT_SECRET` in both `drive-backend` and `docs-backend` services with the same secret
10. Update `OIDC_RP_CLIENT_ID` in both services to use the shared client ID (e.g., `lasuite`)

**6f. Redeploy Gateway**

After all Drive services are deployed, redeploy gateway to pick up new nginx config:
```bash
cd gateway
railway up
cd ..
```

### Step 7: Deploy Docs Application (Optional)

**Note**: Docs requires access to the Docs repository for building Docker images. Ensure the Docs repository is accessible.

**7a. Create Docs Database**

In Railway PostgreSQL service, create the `impress` database:
```bash
railway ssh -s Postgres
psql -c "CREATE DATABASE impress;"
exit
```

**7b. Deploy Docs Backend**

**Create the service** (if not already created):
```bash
railway add -s docs-backend
```

**Deploy the service**:
```bash
cd docs-backend
railway up
cd ..
```

**Important**: The Dockerfile clones the Docs repo automatically during build, so no manual build context setup is needed.

Set environment variables in Railway dashboard for `docs-backend` service:
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<generate-secure-key>` (different from Drive)
- `DJANGO_SETTINGS_MODULE=impress.settings`
- `DJANGO_ALLOWED_HOSTS=gateway-production-0504.up.railway.app,docs-backend.railway.internal,healthcheck.railway.app` (Note: Use `DJANGO_` prefix for django-configurations. Include both gateway URL and internal hostname for y-provider access)
- `CSRF_TRUSTED_ORIGINS=https://gateway-production-0504.up.railway.app`
- `CORS_ALLOWED_ORIGINS=https://gateway-production-0504.up.railway.app`
- `DJANGO_CSRF_COOKIE_SAMESITE=None` (Required for cookies to work behind proxy - must be None when Secure=True. Note: Use `DJANGO_` prefix for django-configurations)
- `DJANGO_SESSION_COOKIE_SAMESITE=None` (Required for session cookies to work behind proxy - must be None when Secure=True. Note: Use `DJANGO_` prefix for django-configurations)
- `DJANGO_CSRF_COOKIE_SECURE=True` (Required for CSRF cookies to work over HTTPS. Note: Use `DJANGO_` prefix for django-configurations)
- `DJANGO_SESSION_COOKIE_SECURE=True` (Required for session cookies to work over HTTPS. Note: Use `DJANGO_` prefix for django-configurations)
- **Database connection** (Docs uses individual DB variables, NOT `DATABASE_URL`):
  - `DB_HOST=postgres.railway.internal` (MUST be set - defaults to `localhost` otherwise)
  - `DB_NAME=railway` (or `impress` if using separate database)
  - `DB_USER=postgres` (or your PostgreSQL username)
  - `DB_PASSWORD=<your-postgres-password>` (from PostgreSQL service)
  - `DB_PORT=5432`
  
  **Note**: Unlike Drive which uses `DATABASE_URL`, Docs uses individual `DB_*` environment variables. The `DB_HOST` is critical - if not set, it defaults to `localhost` and will fail to connect.
- `REDIS_URL=redis://default:PASSWORD@redis.railway.internal:6379/1` (use Railway's provided Redis connection string which includes authentication - format: `redis://default:PASSWORD@redis.railway.internal:6379/1`. Note: DB 1, Drive uses DB 0)
- `CELERY_BROKER_URL=redis://default:PASSWORD@redis.railway.internal:6379/1` (must match REDIS_URL format - use the same connection string with authentication)
  
  **Note**: Railway's managed Redis requires authentication. Use the connection string provided in the Redis service variables (it will include the password). The format is: `redis://default:PASSWORD@redis.railway.internal:6379/1`
- `AWS_S3_ENDPOINT_URL=<your-s3-endpoint>`
- `AWS_S3_ACCESS_KEY_ID=<your-access-key>`
- `AWS_S3_SECRET_ACCESS_KEY=<your-secret-key>`
- `AWS_S3_REGION_NAME=<region>`
- `AWS_STORAGE_BUCKET_NAME=impress-media-storage` (or your Docs bucket name)
- `OIDC_RP_CLIENT_ID=lasuite` (same as Drive - shared client for SSO)
- `OIDC_RP_CLIENT_SECRET=<same-as-drive-backend>` (same secret as Drive - from Step 6e)
- `API_DOCUMENT_THROTTLE_RATE=200/minute` (Optional: Increase document API throttle rate from default 80/minute. Use higher values like `200/minute` or `500/minute` if you experience 429 errors)
- `OIDC_OP_JWKS_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/certs`
- `OIDC_OP_AUTHORIZATION_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/auth`
- `OIDC_OP_TOKEN_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/token`
- `OIDC_OP_USER_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/userinfo`
- `OIDC_OP_LOGOUT_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/logout`
- `LOGIN_REDIRECT_URL=https://gateway-production-0504.up.railway.app/docs/`
- `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (redirects to root after logout)
- `COLLABORATION_BACKEND_BASE_URL=http://docs-backend.railway.internal:8000`
- `COLLABORATION_SERVER_SECRET=<generate-secure-secret>` (must match docs-yprovider)
- `COLLABORATION_API_URL=http://docs-yprovider.railway.internal:4444/api/` (API endpoint for y-provider - use the port that y-provider is running on. If you set `PORT=4444` for y-provider, use `:4444`. Otherwise check Railway dashboard for the actual port)
- `Y_PROVIDER_API_KEY=<generate-secure-key>` (must match docs-yprovider)

**Email Configuration** (Required for document invitations and notifications):

**Recommended: Resend REST API** (works on Railway which blocks SMTP ports, free tier: 100 emails/day):
- `RESEND_API_KEY=<your-resend-api-key>` (get from https://resend.com → API Keys → Create API Key)
- `DJANGO_EMAIL_FROM=noreply@yourdomain.com` (must verify domain with Resend - see https://resend.com/domains)
- `DJANGO_EMAIL_BRAND_NAME=LaSuite Docs` (Optional)

**Important**: The default `EMAIL_BACKEND` is already set to `core.email_backends.ResendEmailBackend`. If you have `DJANGO_EMAIL_BACKEND` set to `django.core.mail.backends.smtp.EmailBackend`, you must either:
- **Remove** `DJANGO_EMAIL_BACKEND` from Railway (recommended - uses default Resend backend), OR
- **Change** `DJANGO_EMAIL_BACKEND` to `core.email_backends.ResendEmailBackend`

**Note**: Railway blocks SMTP ports (25, 587, 465), so the default backend uses Resend's REST API instead of SMTP. This works seamlessly with Django's email system.

**Alternative: SMTP** (only if your platform allows SMTP ports):
- `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`
- `DJANGO_EMAIL_HOST=smtp.resend.com` (or your SMTP server)
- `DJANGO_EMAIL_PORT=587`
- `DJANGO_EMAIL_HOST_USER=resend` (or your SMTP username)
- `DJANGO_EMAIL_HOST_PASSWORD=<your-smtp-password>`
- `DJANGO_EMAIL_USE_TLS=True`
- `DJANGO_EMAIL_USE_SSL=False`
- `DJANGO_EMAIL_FROM=noreply@yourdomain.com`
- `DJANGO_EMAIL_BRAND_NAME=LaSuite Docs` (Optional)

**For development/testing** (emails print to logs, no API/SMTP needed):
- `DJANGO_EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend` (no other email settings needed)

See `docs-backend/.env.example` for complete list.

**Note**: The Dockerfile automatically runs migrations on startup. If you encounter "relation does not exist" errors:
```bash
railway ssh -s docs-backend
python manage.py migrate --noinput
exit
```

**7c. Deploy Docs Frontend**

**Create the service** (if not already created):
```bash
railway add -s docs-frontend
```

**Deploy the service**:
```bash
cd docs-frontend
railway up
cd ..
```

Update build args in Railway dashboard if gateway domain differs from `gateway-production-0504.up.railway.app`.

Set environment variables:
- `NEXT_PUBLIC_API_BASE_PATH=/api/docs` (or `/api/v1.0` - Docs uses `/api/v1.0/` directly)
- `NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app`

**7d. Deploy Docs Worker**

**Create the service** (if not already created):
```bash
railway add -s docs-worker
```

**Deploy the service**:
```bash
cd docs-worker
railway up
cd ..
```

Set environment variables (same as backend, excluding OIDC/web-specific ones):
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<same-as-docs-backend>`
- **Database connection** (same as docs-backend):
  - `DB_HOST=postgres.railway.internal`
  - `DB_NAME=railway` (or `impress` - same as docs-backend)
  - `DB_USER=postgres`
  - `DB_PASSWORD=<same-as-docs-backend>`
  - `DB_PORT=5432`
- `REDIS_URL=redis://default:PASSWORD@redis.railway.internal:6379/1` (use Railway's provided Redis connection string which includes authentication - format: `redis://default:PASSWORD@redis.railway.internal:6379/1`)
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/1` (must match REDIS_URL format)
  
  **Note**: If Railway's managed Redis requires authentication, use the connection string provided in the Redis service variables (it will include the password). The format is typically: `redis://:password@redis.railway.internal:6379/1`
- `AWS_S3_*` (same as docs-backend)

**7e. Deploy Docs Y-Provider**

**Create the service** (if not already created):
```bash
railway add -s docs-yprovider
```

**Deploy the service**:
```bash
cd docs-yprovider
railway up
cd ..
```

Set environment variables:
- `COLLABORATION_BACKEND_BASE_URL=http://docs-backend.railway.internal:8000`
- `COLLABORATION_SERVER_SECRET=<same-as-docs-backend>`
- `Y_PROVIDER_API_KEY=<same-as-docs-backend>`
- `COLLABORATION_SERVER_ORIGIN=https://gateway-production-0504.up.railway.app` (gateway URL - WebSocket connections will be rejected if origin doesn't match)
- `API_VERSION=docs/v1.0` (must match docs-backend API_VERSION - determines API path prefix)
- `PORT=4444` (default WebSocket port)

**7f. Verify Keycloak Client Configuration**

Since both Drive and Docs use the same shared Keycloak client (configured in Step 6e), no additional client setup is needed. Verify that both backends are using:
- Same `OIDC_RP_CLIENT_ID` (e.g., `lasuite`)
- Same `OIDC_RP_CLIENT_SECRET`

This enables single sign-on - users authenticate once with Keycloak and can access both Drive and Docs without logging in again.

**7g. Redeploy Gateway**

After all Docs services are deployed, redeploy gateway to pick up new nginx config:
```bash
cd gateway
railway up
cd ..
```

### Step 8: Make Gateway Public

In Railway dashboard:
1. Select the "gateway" service
2. Go to "Settings" → "Networking"
3. Click "Generate Domain"
4. Copy the generated URL (e.g., `your-project.up.railway.app`)

### Step 9: Test!

Open your browser and visit the Railway domain. You should see the Hello World page!

**Your domain**: https://gateway-production-0504.up.railway.app

```bash
# Test via curl
curl https://gateway-production-0504.up.railway.app
curl https://gateway-production-0504.up.railway.app/health
curl https://gateway-production-0504.up.railway.app/api/info

# Test Keycloak (if deployed)
curl https://gateway-production-0504.up.railway.app/auth/health/ready

# Test Drive (if deployed)
curl https://gateway-production-0504.up.railway.app/drive/
curl https://gateway-production-0504.up.railway.app/api/v1.0/config/

# Test Docs (if deployed)
curl https://gateway-production-0504.up.railway.app/docs/
curl https://gateway-production-0504.up.railway.app/api/v1.0/documents/
```

## Local Testing (Optional)

Test locally before deploying to Railway:

```bash
# Build and run with Docker Compose
docker-compose up --build

# Access at http://localhost:8080
```

## Verification Checklist

- [ ] Gateway service is running
- [ ] Frontend service is running
- [ ] Keycloak service is running (if deployed)
- [ ] PostgreSQL is provisioned
- [ ] Gateway has public domain
- [ ] Can access Hello World page in browser
- [ ] Health check returns "healthy"
- [ ] API endpoint returns JSON
- [ ] Keycloak admin console accessible at `/auth/admin` (if deployed)
- [ ] Drive database created (if deploying Drive)
- [ ] Drive backend service running (if deployed)
- [ ] Drive frontend accessible at `/drive/` (if deployed)
- [ ] Drive API accessible at `/api/v1.0/` (if deployed)
- [ ] Drive worker processing tasks (if deployed)
- [ ] Docs database (`impress`) created (if deploying Docs)
- [ ] Docs backend service running (if deployed)
- [ ] Docs frontend accessible at `/docs/` (if deployed)
- [ ] Docs API accessible at `/api/v1.0/documents/` (if deployed)
- [ ] Docs worker processing tasks (if deployed)
- [ ] Docs Y-Provider WebSocket accessible at `/collaboration/` (if deployed)

## Troubleshooting

### Services Won't Start

Check logs:
```bash
railway logs --service gateway
railway logs --service frontend
```

### 502 Bad Gateway

- Ensure frontend service is running
- Check service names match in nginx.conf
- Wait a minute for services to fully start

### Can't Access Public URL

- Verify gateway service has domain generated
- Check gateway service is running
- Try accessing `/health` endpoint first

### Drive Backend Database Connection Errors

**Error**: `Could not connect to database: connection failed: connection to server at "127.0.0.1", port 5432 failed: Connection refused`

**Cause**: The `DATABASE_URL` environment variable is either:
- Not set in Railway dashboard
- Using `localhost` or `127.0.0.1` instead of `postgres.railway.internal`
- Using the wrong database name

**Fix**:
1. Go to Railway dashboard → `drive-backend` service → "Variables" tab
2. Check if `DATABASE_URL` is set
3. Verify it uses `postgres.railway.internal` as the host (NOT `localhost` or `127.0.0.1`)
4. Verify it uses `drive` as the database name (NOT `railway`)
5. Example format:
   ```
   postgresql://postgres:YOUR_PASSWORD@postgres.railway.internal:5432/drive
   ```
6. If the variable is missing or incorrect, add/update it in Railway dashboard
7. Redeploy the service: `railway up --service drive-backend`

### Drive Backend "relation does not exist" errors

If you see errors like `relation "drive_user" does not exist`:

1. **First verify database connection** (see above) - connection errors often cause migration issues
2. Check if migrations ran during startup (check backend logs)
3. If migrations didn't run or failed, run them manually:
   ```bash
   railway ssh -s drive-backend
   python manage.py migrate --noinput
   exit
   ```
4. Verify the `drive` database exists:
   ```bash
   railway ssh -s Postgres
   psql -c "\l" | grep drive
   exit
   ```
5. If database doesn't exist, create it:
   ```bash
   railway ssh -s Postgres
   psql -c "CREATE DATABASE drive;"
   exit
   ```

### Docs Backend Database Connection Errors

**Error**: `Could not connect to database: connection failed: connection to server at "127.0.0.1", port 5432 failed: Connection refused`

**Cause**: Docs uses individual `DB_*` environment variables (NOT `DATABASE_URL` like Drive). The `DB_HOST` variable is either:
- Not set (defaults to `localhost`)
- Set incorrectly

**Fix**:
1. Go to Railway dashboard → `docs-backend` service → "Variables" tab
2. Set the following database environment variables:
   - `DB_HOST=postgres.railway.internal` (MUST be set - this is the issue!)
   - `DB_NAME=railway` (or `impress` if you want a separate database)
   - `DB_USER=postgres` (your PostgreSQL username)
   - `DB_PASSWORD=<your-postgres-password>` (from PostgreSQL service)
   - `DB_PORT=5432`
3. Verify `DB_HOST` uses `postgres.railway.internal` (NOT `localhost` or `127.0.0.1`)
4. After setting these variables, redeploy: `railway up --service docs-backend`

### 429 Too Many Requests Errors

**Error**: `429 Too Many Requests` when accessing document endpoints (e.g., `/api/docs/v1.0/documents/{id}/`)

**Cause**: The Docs backend throttles document API requests to **80 requests/minute per user** by default. If your frontend makes frequent requests (polling, WebSocket reconnections, etc.), you may hit this limit.

**Fix**:
1. Go to Railway dashboard → `docs-backend` service → "Variables" tab
2. Add/update the environment variable:
   - `API_DOCUMENT_THROTTLE_RATE=200/minute` (or higher like `500/minute`)
3. Redeploy the service: `railway up --service docs-backend`
4. The throttle rate accepts formats like:
   - `200/minute` (200 requests per minute)
   - `500/minute` (500 requests per minute)
   - `1000/hour` (1000 requests per hour)

**Note**: Higher throttle rates will allow more requests but may increase server load. Monitor your backend logs and resource usage.

### Docs Backend "relation does not exist" errors

If you see errors like `relation "core_user" does not exist`:

1. **First verify database connection** (see above) - connection errors often cause migration issues
2. Check if migrations ran during startup (check backend logs)
3. If migrations didn't run or failed, run them manually:
   ```bash
   railway ssh -s docs-backend
   python manage.py migrate --noinput
   exit
   ```
4. Verify the `impress` database exists:
   ```bash
   railway ssh -s Postgres
   psql -c "\l" | grep impress
   exit
   ```
5. If database doesn't exist, create it:
   ```bash
   railway ssh -s Postgres
   psql -c "CREATE DATABASE impress;"
   exit
   ```

### Connection Refused Errors (Gateway to Backend)

**Error**: `connect() failed (111: Connection refused) while connecting to upstream`

**Cause**: The backend service isn't running or isn't listening on the expected port.

**Fix**:

1. **Check if the service is running**:
   ```bash
   railway logs --service docs-backend --tail 50
   # or
   railway logs --service drive-backend --tail 50
   ```

2. **Verify PORT environment variable is set**:
   - Go to Railway dashboard → `docs-backend` service → "Variables" tab
   - Ensure `PORT=8000` is set (or check what port Railway assigned)
   - If not set, add it: `PORT=8000`

3. **Check service logs for startup errors**:
   Look for:
   - Migration errors
   - Database connection errors
   - Gunicorn startup errors
   - Port binding errors

4. **Verify the service is listening on the correct port**:
   ```bash
   railway ssh -s docs-backend
   netstat -tlnp | grep 8000
   # or
   ss -tlnp | grep 8000
   exit
   ```

5. **Check if the service is restarting**:
   - Go to Railway dashboard → Service → "Deployments" tab
   - Look for frequent restarts or failed deployments
   - Check if health checks are failing

6. **If the service keeps crashing**, check:
   - Database connection (see "Database Connection Errors" above)
   - Environment variables are set correctly
   - Service has enough memory/resources
   - **OIDC/Keycloak configuration** (see below)

7. **Check Keycloak client configuration** (if OIDC-related errors in logs):
   - Go to Keycloak admin: `https://gateway-production-0504.up.railway.app/auth/admin`
   - Select the `lasuite` realm → Clients → `lasuite` client
   - Verify **Root URL** is set to: `https://gateway-production-0504.up.railway.app` (NOT `/drive` or `/docs`)
   - Verify **Admin URL** is set to: `https://gateway-production-0504.up.railway.app` (should match Root URL)
   - Verify **Valid redirect URIs** includes:
     - `https://gateway-production-0504.up.railway.app/api/drive/v1.0/callback/*`
     - `https://gateway-production-0504.up.railway.app/api/docs/v1.0/callback/*`
   - Verify **Web origins** includes: `https://gateway-production-0504.up.railway.app`
   - If Root URL or Admin URL is set to `/drive`, change both to the base domain and save

8. **Redeploy the service**:
   ```bash
   cd deploy_test/docs-backend
   railway up
   ```

### Docs Backend 401 "Authentication credentials were not provided" for POST Requests

**Symptoms**: GET requests to `/api/v1.0/documents/` work (return 200), but POST requests fail with 401 "Authentication credentials were not provided".

**Cause**: Django REST Framework's `SessionAuthentication` may be failing CSRF validation for POST requests, which prevents the session from being recognized.

**Diagnosis**:
1. Verify cookies are being sent:
   - In Chrome DevTools → Network → POST request → Request Headers
   - Check that `Cookie` header includes both `docs_sessionid=...` and `csrftoken=...`
2. Verify CSRF token is being sent:
   - Check that `X-CSRFToken` header is present in the POST request
   - Verify the `X-CSRFToken` value matches the `csrftoken` cookie value
3. Verify environment variables are set in Railway dashboard for `docs-backend`:
   - `DJANGO_CSRF_COOKIE_SAMESITE=None`
   - `DJANGO_SESSION_COOKIE_SAMESITE=None`
   - `DJANGO_CSRF_COOKIE_SECURE=True`
   - `DJANGO_SESSION_COOKIE_SECURE=True`
   - `CSRF_TRUSTED_ORIGINS=https://gateway-production-0504.up.railway.app`

**Solutions**:
1. **Verify environment variables are set** (see above)
2. **Check if session cookie is being read correctly**:
   - **CRITICAL**: Docs should use `docs_sessionid` cookie, but if both `sessionid` and `docs_sessionid` are present, Django might be reading the wrong one
   - **Root Cause**: If both apps (Drive and Docs) use `sessionid`, they share the same cookie, causing authentication conflicts
   - **Solution**: Clear all cookies and re-login to Docs to ensure only `docs_sessionid` is set
   - Django uses `SESSION_COOKIE_NAME = "docs_sessionid"` to know which cookie to read
   - If `sessionid` cookie exists, it might override `docs_sessionid` causing conflicts
3. **Check Redis connectivity**:
   - Sessions are stored in Redis cache
   - Verify `REDIS_URL` is set correctly in `docs-backend` service
   - **Important**: Railway's managed Redis requires authentication - use the full connection string: `redis://default:PASSWORD@redis.railway.internal:6379/1`
   - Ensure Redis is accessible from `docs-backend`
   - If Redis connection fails, sessions won't be stored/retrieved correctly, causing authentication to fail
4. **Check authentication order**:
   - DRF tries authentication classes in order: `OIDCAuthentication` first, then `SessionAuthentication`
   - If `OIDCAuthentication` raises an exception (instead of returning `None`), it prevents `SessionAuthentication` from running
   - This is unlikely if GET requests work, but worth checking
5. **Temporary workaround** (if needed):
   - If CSRF is the issue, you can temporarily disable CSRF validation for API endpoints by creating a custom authentication class
   - However, this is not recommended for production - fix the root cause instead

**Note**: If Drive works with the same setup, compare the environment variables and configuration between `drive-backend` and `docs-backend` to identify differences.

### Invalid Redirect URI on Logout

**Symptoms**: When logging out of Docs (or Drive), you get an "invalid redirect uri" error from Keycloak.

**Cause**: The logout redirect URL is not configured in Keycloak's "Valid post logout redirect URIs" setting.

**Solution**:
1. Go to Keycloak admin: `https://gateway-production-0504.up.railway.app/auth/admin`
2. Select the `lasuite` realm (or your realm name)
3. Go to "Clients" → Select the client (e.g., `lasuite`)
4. Go to "Settings" tab
5. Scroll down to "Valid post logout redirect URIs"
6. Ensure the following URLs are included (one per line):
   ```
   https://gateway-production-0504.up.railway.app/
   https://gateway-production-0504.up.railway.app/api/drive/v1.0/logout-callback/*
   https://gateway-production-0504.up.railway.app/api/docs/v1.0/logout-callback/*
   ```
   
   **Note**: 
   - The root URL (`https://gateway-production-0504.up.railway.app/`) is the final destination after logout - all logouts redirect here.
   - The logout callback URLs (`/api/drive/v1.0/logout-callback/*` and `/api/docs/v1.0/logout-callback/*`) must be included, as these are the intermediate URLs that Keycloak redirects to during the logout flow. The wildcard `*` allows any query parameters.
7. Click "Save"
8. Try logging out again

**Note**: The logout redirect URLs must match the `LOGOUT_REDIRECT_URL` environment variables set in the backend services:
- Drive: `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (redirects to root)
- Docs: `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (redirects to root)

The root URL (`/`) is the only final destination needed, as all logouts redirect to the homepage regardless of which app initiated the logout.

## What's Next?

Once this works, you have successfully deployed both Drive and Docs applications!

The deployment includes:
- Drive application (backend + frontend + worker)
- Docs application (backend + frontend + worker + Y-Provider)
- Keycloak authentication
- Unified domain with path-based routing

## Clean Up

To remove the test deployment:

```bash
# Delete project via Railway dashboard
# Or use CLI:
railway down
```

---

**Total Time**: ~5-10 minutes
**Cost**: Railway Hobby plan ($5-20/month depending on usage)

