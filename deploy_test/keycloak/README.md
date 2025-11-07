# Keycloak Service - Deploy Test

Keycloak OIDC authentication provider for testing Railway deployment.

## Overview

This service provides authentication for the deploy_test environment using Keycloak as the OIDC provider.

## Railway Deployment

### 1. Deploy Keycloak Service

In Railway dashboard:
1. Click "New" → "Empty Service"
2. Name it: `keycloak`
3. Connect to your Git repository
4. Set root directory: `deploy_test/keycloak`
5. Railway will detect `railway.json` and deploy

### 2. Deploy with Dockerfile

The service uses a Dockerfile that extends the official Keycloak image:
- Dockerfile uses `quay.io/keycloak/keycloak:latest` directly (no build step)
- No custom providers are added (to avoid memory issues during build)
- Configured for Railway deployment with proper health checks

**⚠️ IMPORTANT - Railway Memory Requirement:**

Keycloak is **memory-intensive** and requires at least **Railway Hobby plan** (2GB+ RAM). The free tier (~512MB-1GB RAM) is insufficient and will cause OOM (Out of Memory) crashes, even with reduced memory settings.

**Recommended Plans:**
- **Hobby Plan**: Minimum for Keycloak deployment (2GB RAM) ✅ **CONFIRMED WORKING**
- **Pro Plan**: Better for production workloads (more resources available)

If you need to add custom providers, you'll need to build the image which requires even more memory during the build phase.

### 3. Create Keycloak Database

Keycloak needs its own database in PostgreSQL:

```bash
# Create keycloak database
railway ssh -s Postgres
psql -c "CREATE DATABASE keycloak;"
exit
```

Or via Railway dashboard:
1. Go to PostgreSQL service
2. Open "Data" tab
3. Run SQL: `CREATE DATABASE keycloak;`

### 4. Set Environment Variables

In Railway dashboard for **keycloak** service, add these variables:

#### Database Configuration
```
KC_DB=postgres
KC_DB_URL_HOST=postgres.railway.internal
KC_DB_URL_DATABASE=keycloak
KC_DB_USERNAME=<your-postgres-username>
KC_DB_PASSWORD=<your-postgres-password>
KC_DB_SCHEMA=public
```

#### Keycloak Admin
```
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=<secure-password>
```

#### Hostname & Proxy
```
KC_HOSTNAME=https://gateway-production-0504.up.railway.app/auth
KC_PROXY_HEADERS=xforwarded
KC_HTTP_ENABLED=true
PROXY_ADDRESS_FORWARDING=true
```

#### Memory Configuration (IMPORTANT for Railway Free Tier)
```
JAVA_OPTS_KC_HEAP=-XX:MaxRAMPercentage=40.0 -XX:MinRAMPercentage=30.0 -XX:InitialRAMPercentage=20.0
```

**Note**: Since Keycloak is exposed at `/auth` through the reverse proxy, we use a full URL for `KC_HOSTNAME` as recommended in the [Keycloak documentation](https://www.keycloak.org/server/reverseproxy).

**Memory Settings**: Set `JAVA_OPTS_KC_HEAP` environment variable to reduce Keycloak's memory usage from default 70% to 40% of RAM. This helps prevent OOM kills on Railway's free tier, though Hobby plan is still recommended.

**Important**: Replace `<your-postgres-username>` and `<your-postgres-password>` with actual values from your PostgreSQL service.

#### Additional Production Settings (Optional)
For production deployments, you may want to use `start` instead of `start-dev`:

Update the Dockerfile CMD to:
```dockerfile
CMD ["start", "--proxy=edge", "--hostname-strict=false", "--http-enabled=true"]
```

### 5. Deploy

```bash
# Deploy keycloak service
cd keycloak
railway up

# Watch logs
railway logs --service keycloak --follow
```

Wait for Keycloak to start. You should see:
```
Keycloak X.X.X started
Listening on: http://0.0.0.0:8080
```

**Important**: After Keycloak starts successfully, redeploy the gateway service so it can discover Keycloak's network address:
```bash
cd gateway
railway up
```

## Accessing Keycloak

### Admin Console

Access via gateway:
```
https://gateway-production-0504.up.railway.app/auth/admin
```

Login with:
- Username: `admin` (or your KEYCLOAK_ADMIN value)
- Password: Your KEYCLOAK_ADMIN_PASSWORD

### Health Check

```bash
# Health check endpoint (checks if server is running)
curl https://gateway-production-0504.up.railway.app/auth/health/live

# Readiness endpoint (checks if server and database are ready)
curl https://gateway-production-0504.up.railway.app/auth/health/ready
```

The Railway health check uses `/health/live` which only checks if the server is running. Use `/health/ready` to verify database connectivity.

## Local Testing (Docker Compose)

For local testing, Keycloak is configured in `docker-compose.yml`:

```bash
# Start all services including Keycloak
docker-compose up --build

# Access Keycloak locally
open http://localhost:8080/auth/admin
```

## Basic Realm Setup

After deploying, create a test realm:

1. Access admin console
2. Click "Create Realm"
3. Name: `test`
4. Click "Create"

### Create Test Client

1. Go to "Clients" → "Create client"
2. Client ID: `test-app`
3. Client authentication: ON
4. Valid redirect URIs: `https://gateway-production-0504.up.railway.app/*`
5. Web origins: `https://gateway-production-0504.up.railway.app`
6. Save

### Create Test User

1. Go to "Users" → "Create user"
2. Username: `testuser`
3. Email: `test@example.com`
4. Email verified: ON
5. Create
6. Go to "Credentials" tab
7. Set password
8. Temporary: OFF
9. Save

## Troubleshooting

### Keycloak Won't Start

Check logs:
```bash
railway logs --service keycloak --tail 100
```

Common issues:
- Database connection failed: Check KC_DB_* variables
- Port conflict: Ensure no other service uses port 8080
- Missing admin password: Set KEYCLOAK_ADMIN_PASSWORD

### Can't Access Admin Console

1. Verify gateway is routing `/auth` correctly
2. Check keycloak service is running
3. Verify KC_HOSTNAME matches your gateway domain
4. Check gateway logs for proxy errors

### Database Connection Errors

1. Ensure `keycloak` database exists in PostgreSQL
2. Verify KC_DB_USERNAME and KC_DB_PASSWORD are correct
3. Check KC_DB_URL_HOST is `postgres.railway.internal`
4. Ensure keycloak service has reference to postgres

## Environment Variables Reference

| Variable | Required | Example | Description |
|----------|----------|---------|-------------|
| KC_DB | Yes | `postgres` | Database type |
| KC_DB_URL_HOST | Yes | `postgres.railway.internal` | Database host |
| KC_DB_URL_DATABASE | Yes | `keycloak` | Database name |
| KC_DB_USERNAME | Yes | `postgres` | Database user |
| KC_DB_PASSWORD | Yes | `secret123` | Database password |
| KEYCLOAK_ADMIN | Yes | `admin` | Admin username |
| KEYCLOAK_ADMIN_PASSWORD | Yes | `admin123` | Admin password |
| KC_HOSTNAME | Yes | `https://gateway-production-0504.up.railway.app/auth` | Full URL including path (per Keycloak docs) |
| KC_PROXY_HEADERS | Yes | `xforwarded` | Proxy headers to accept (`xforwarded` or `forwarded`) |
| KC_HTTP_ENABLED | Yes | `true` | Enable HTTP (required for edge termination) |
| PROXY_ADDRESS_FORWARDING | Yes | `true` | Forward proxy headers |
| JAVA_OPTS_KC_HEAP | Recommended | `-XX:MaxRAMPercentage=40.0 -XX:MinRAMPercentage=30.0 -XX:InitialRAMPercentage=20.0` | Reduce memory usage (optional on Hobby plan) |

## Next Steps

1. Deploy Keycloak service to Railway
2. Create keycloak database
3. Set all required environment variables
4. Access admin console
5. Create test realm and client
6. Test authentication flow

## Resources

- Keycloak Documentation: https://www.keycloak.org/documentation
- Railway Docs: https://docs.railway.app
- OIDC Specification: https://openid.net/connect/

