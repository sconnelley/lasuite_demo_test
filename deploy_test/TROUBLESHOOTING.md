# Troubleshooting Guide - Deploy Test

## Gateway Service Failing After Setting Public Domain

### Symptoms
- Gateway service shows as "crashed" or "failed" in Railway dashboard
- Service was working before generating public domain
- Health checks failing

### Common Causes

#### 1. Port Configuration Issue

**Problem**: Railway assigns a dynamic `PORT` environment variable, but nginx is hardcoded to listen on port 80.

**Solution**: The updated `start.sh` script now handles this automatically by replacing port 80 with Railway's `PORT` value.

**Verify**:
```bash
# Check Railway logs
railway logs --service gateway

# Look for:
# "Railway PORT detected: XXXX"
# "nginx: configuration file /etc/nginx/nginx.conf test is successful"
```

#### 2. Frontend Service Not Running

**Problem**: Gateway tries to proxy to frontend, but frontend service is down or not deployed.

**Solution**:
```bash
# Check frontend service status
railway logs --service frontend

# Ensure frontend is running first
cd frontend
railway up
```

#### 3. Service Name Mismatch

**Problem**: nginx.conf references `frontend:3000` but Railway service has different name.

**Solution**: Verify service names match in Railway dashboard:
- Gateway service should reference: `frontend`
- Frontend service should be named: `frontend`

**Check nginx.conf**:
```nginx
upstream frontend {
    server frontend:3000;  # Must match Railway service name
}
```

#### 4. Health Check Failing

**Problem**: Railway health check can't reach `/health` endpoint.

**Solution**: 
1. Check health check configuration in `railway.json`:
```json
{
  "deploy": {
    "healthcheckPath": "/health",
    "healthcheckTimeout": 100
  }
}
```

2. Test health check manually:
```bash
# From Railway shell
curl http://localhost:$PORT/health
```

#### 5. Missing Dependencies

**Problem**: nginx base image missing required tools (wget for health check).

**Solution**: Already included in the Dockerfile, but verify:
```dockerfile
FROM nginx  # Includes wget by default
```

## Step-by-Step Debugging

### Step 1: Check Service Logs

```bash
# View gateway logs
railway logs --service gateway --tail 100

# Look for errors like:
# - "nginx: [emerg] bind() to 0.0.0.0:80 failed"
# - "connect() failed (111: Connection refused) while connecting to upstream"
# - "no resolver defined to resolve frontend"
```

### Step 2: Verify Frontend is Running

```bash
# Check frontend status
railway status

# Should show:
# ✓ frontend: Running
```

### Step 3: Test Health Check Locally

```bash
# Build and test locally first
cd gateway
docker build -t test-gateway .
docker run -p 8080:80 -e PORT=80 test-gateway

# In another terminal
curl http://localhost:8080/health
# Should return: "Gateway healthy"
```

### Step 4: Check Railway Environment Variables

In Railway dashboard, verify:
- Gateway service has no conflicting PORT variable set manually
- Frontend service is in the same project
- Services can communicate (same network)

### Step 5: Rebuild and Redeploy

```bash
# Force rebuild
cd gateway
railway up --detach

# Watch logs
railway logs --service gateway --follow
```

## Quick Fixes

### Fix 1: Restart Services in Order

```bash
# 1. Ensure frontend is running
railway restart --service frontend

# 2. Wait for frontend to be healthy (check logs)
railway logs --service frontend

# 3. Restart gateway
railway restart --service gateway
```

### Fix 2: Simplify Health Check

If health check keeps failing, temporarily simplify it:

**railway.json**:
```json
{
  "deploy": {
    "healthcheckPath": "/health",
    "healthcheckTimeout": 300,
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 10
  }
}
```

### Fix 3: Check Railway Service Dependencies

In Railway dashboard:
1. Click on gateway service
2. Go to "Settings" → "Service"
3. Verify "Service Dependencies" or ensure frontend is deployed first

## Verification Commands

### Test Gateway Directly

```bash
# Test health endpoint
curl https://gateway-production-0504.up.railway.app/health

# Should return: "Gateway healthy"
```

### Test Frontend Through Gateway

```bash
# Test root endpoint
curl https://gateway-production-0504.up.railway.app/

# Should return: HTML page
```

### Test API Endpoint

```bash
# Test API
curl https://gateway-production-0504.up.railway.app/api/info

# Should return: JSON with service info
```

## Common Error Messages

### Error: "502 Bad Gateway"

**Cause**: Gateway can't reach frontend service

**Solutions**:
1. Check frontend service is running
2. Verify service name in nginx.conf matches Railway service name
3. Check frontend is listening on port 3000
4. Verify services are in same Railway project

### Error: "nginx: [emerg] bind() failed"

**Cause**: Port already in use or permission denied

**Solutions**:
1. Let Railway assign PORT dynamically (don't set manually)
2. Use start.sh script to handle PORT substitution
3. Check no other service is using the same port

### Error: "no resolver defined to resolve frontend"

**Cause**: nginx can't resolve service name

**Solutions**:
1. Add DNS resolver to nginx.conf:
```nginx
resolver 127.0.0.11 valid=30s;  # Docker's internal DNS
```

2. Or use Railway's internal DNS (automatic)

### Error: "upstream timed out"

**Cause**: Frontend taking too long to respond

**Solutions**:
1. Increase proxy timeouts in nginx.conf
2. Check frontend logs for slow responses
3. Verify frontend is actually running

## Railway-Specific Issues

### Issue: Service Restarts Constantly

**Cause**: Health check failing, causing restart loop

**Solution**:
1. Increase health check timeout
2. Check health endpoint returns 200 status
3. Verify health check path is correct

### Issue: Can't Access Internal Services

**Cause**: Services not in same network

**Solution**:
- All services in same Railway project automatically share network
- Use service name (not IP) for internal communication
- Format: `http://service-name:port`

### Issue: Environment Variables Not Working

**Cause**: Variables not set or not available at build time

**Solution**:
1. Set variables in Railway dashboard
2. For build-time variables, use ARG in Dockerfile
3. For runtime variables, use ENV in Dockerfile or Railway settings

## Getting More Help

### View Detailed Logs

```bash
# All logs
railway logs --service gateway

# Follow logs in real-time
railway logs --service gateway --follow

# Last 200 lines
railway logs --service gateway --tail 200
```

### Check Service Status

```bash
# Status of all services
railway status

# Detailed info
railway service
```

### Railway Shell Access

```bash
# Open shell in gateway container
railway shell --service gateway

# Test from inside container
curl http://localhost:$PORT/health
curl http://frontend:3000/health
```

## Prevention

### Best Practices

1. **Deploy in Order**:
   - Frontend first
   - Gateway second
   - Verify each before moving to next

2. **Test Locally First**:
   - Use docker-compose.yml
   - Verify everything works locally
   - Then deploy to Railway

3. **Use Health Checks**:
   - Implement proper health endpoints
   - Return 200 status code
   - Keep checks simple and fast

4. **Monitor Logs**:
   - Check logs after each deployment
   - Look for errors immediately
   - Fix issues before they cascade

5. **Version Control**:
   - Commit working configurations
   - Tag stable versions
   - Easy to rollback if needed

## Still Having Issues?

1. **Check Railway Status**: https://status.railway.app
2. **Railway Discord**: https://discord.gg/railway
3. **Railway Docs**: https://docs.railway.app
4. **Review Logs**: Most issues show up in logs first

## Keycloak "Network is Unreachable" Error

### Symptoms
```
[error] connect() failed (101: Network is unreachable) while connecting to upstream
upstream: "http://[fd12:af4d:8b85:1:2000:a:f93e:8313]:8080/admin"
```

### Common Causes

#### 1. Services Not Linked in Railway

**Problem**: Gateway service cannot reach Keycloak service because they're not linked in Railway.

**Solution**: Link services in Railway dashboard:

1. Go to **gateway** service → **Variables** tab
2. Click **"Add Variable"** or **"Variable Reference"**
3. Select **"Service Reference"** or **"Reference"**
4. Choose **keycloak** service
5. This creates the private network link

**Or via Railway CLI:**
```bash
# Ensure you're in the gateway service directory
cd gateway
railway link  # Link to your project
railway service link keycloak
```

#### 2. Keycloak Service Not Running

**Problem**: Keycloak service is down or crashed.

**Check**:
```bash
railway status  # Shows all services
railway logs --service keycloak --tail 100
```

**Fix**: Deploy/restart Keycloak:
```bash
cd keycloak
railway up
```

#### 3. Service Name Mismatch

**Problem**: nginx.conf uses `keycloak.railway.internal` but Railway service has different name.

**Solution**: 
1. Check actual service name in Railway dashboard
2. Update nginx.conf to match:
```nginx
location /auth/ {
    proxy_pass http://<actual-service-name>.railway.internal:8080/;
}
```

#### 4. Keycloak Not Listening on Port 8080

**Problem**: Keycloak is running but on wrong port or not listening.

**Check Keycloak logs**:
```bash
railway logs --service keycloak | grep -i "listening\|port\|started"
```

Should see something like:
```
Listening on: http://0.0.0.0:8080
Keycloak X.X.X started
```

**Fix**: Ensure Keycloak Dockerfile/CMD sets `--http-port=8080`:
```dockerfile
CMD ["start-dev", "--health-enabled=true", "--http-port=8080", "--import-realm"]
```

### Quick Diagnosis Steps

```bash
# 1. Check if Keycloak is running
railway status

# 2. Check Keycloak logs
railway logs --service keycloak --tail 50

# 3. Verify service name matches
# Look in Railway dashboard for exact service name

# 4. Test from gateway service (if you have shell access)
railway run --service gateway curl http://keycloak.railway.internal:8080/health/live
```

### Most Likely Fix

**Note**: Railway's private networking (`servicename.railway.internal`) works automatically for services in the same project. You don't need to manually link services - they just need to be in the same Railway project.

**If you see "Network is unreachable"**: Keycloak isn't running or crashed during startup. Check Keycloak logs.

**If you see "Connection timeout"**: Keycloak is starting but taking too long or stuck.

**Diagnosis Steps:**

```bash
# 1. Check if Keycloak service is actually running
railway status  # Shows all services

# 2. Check Keycloak logs - look for startup messages
railway logs --service keycloak --tail 100

# Look for these success messages:
# - "Keycloak X.X.X started"
# - "Listening on: http://0.0.0.0:8080"
# - "Added user 'admin' to realm 'master'"

# 3. Check for errors in logs:
railway logs --service keycloak | grep -i "error\|exception\|failed"

# 4. Check if Keycloak is listening on port 8080
railway logs --service keycloak | grep -i "8080\|listening\|port"
```

**Common Issues:**

#### Issue 1: Keycloak Crashed/Not Started

**Symptoms**: No "Keycloak started" message in logs

**Fix**:
1. Check for database connection errors
2. Verify all environment variables are set (see README)
3. Check if database exists:
   ```bash
   railway ssh -s Postgres
   psql -c "\l" | grep keycloak
   exit
   ```

#### Issue 2: Keycloak Stuck in Startup

**Symptoms**: Logs show "Starting Keycloak..." but never finishes

**Fix**:
1. Keycloak can take 2-5 minutes to start (especially first time)
2. Wait longer or check database connectivity
3. Verify `KC_DB_*` environment variables are correct

#### Issue 3: Wrong Port Configuration

**Symptoms**: Keycloak started but on different port

**Fix**: 
1. Check Keycloak logs for actual listening port
2. Update nginx.conf if port differs
3. Or ensure `PORT=8080` is set in Railway for Keycloak service

#### Issue 4: Missing Required Environment Variables

**Verify these are set in Railway for keycloak service:**
```
KC_DB=postgres
KC_DB_URL_HOST=postgres.railway.internal
KC_DB_URL_DATABASE=keycloak
KC_DB_USERNAME=<your-postgres-username>
KC_DB_PASSWORD=<your-postgres-password>
KC_HOSTNAME=https://gateway-production-0504.up.railway.app/auth
KC_PROXY_HEADERS=xforwarded
KC_HTTP_ENABLED=true
PROXY_ADDRESS_FORWARDING=true
KEYCLOAK_ADMIN=admin
KEYCLOAK_ADMIN_PASSWORD=<secure-password>
```

**Action Items:**
1. Check Keycloak logs immediately after deployment
2. Verify all environment variables are set
3. Ensure `keycloak` database exists in PostgreSQL
4. Wait 3-5 minutes for Keycloak to fully start (first startup is slow)
5. Check Railway service status - make sure it shows "Deployed" not "Failed"

## Keycloak "Killed" During Build (OOM Error)

### Symptoms
```
/opt/keycloak/bin/kc.sh: line 169:    76 Killed
'java' -Dkc.config.build-and-exit=true ...
```

### Explanation

**What happened**: The Keycloak build process (`kc.sh build`) was killed by Linux's OOM (Out of Memory) killer. This happens during the Docker build phase when Keycloak tries to compile/optimize the server.

**Why it happened**: 
- Keycloak's build process is **memory-intensive** (can use 1-2GB+ RAM)
- Railway's free tier typically has **~512MB-1GB** available during builds
- The build step exceeded available memory → OOM killer terminated it

### Solution 1: Remove Build Step (RECOMMENDED)

If you're **not adding custom providers**, skip the build step entirely:

**Before** (causes OOM):
```dockerfile
FROM quay.io/keycloak/keycloak:25.0.6 AS builder
RUN /opt/keycloak/bin/kc.sh build  # ❌ Memory-intensive
FROM quay.io/keycloak/keycloak:latest
COPY --from=builder /opt/keycloak/ /opt/keycloak/
```

**After** (works on Railway):
```dockerfile
FROM quay.io/keycloak/keycloak:latest
# No build step needed - official image works without building
CMD ["start-dev", "--health-enabled=true", "--http-port=8080"]
```

The Dockerfile has been updated to use this approach.

### Solution 2: Upgrade Railway Plan

If you **must** build (e.g., adding custom providers):

1. **Upgrade Railway plan** to get more memory:
   - Free tier: ~512MB-1GB
   - Pro tier: 2GB+ (should be enough)

2. **Or use Railway's build settings**:
   - In Railway dashboard → Service → Settings
   - Increase build memory allocation if available

### Solution 3: Build Locally

Build the image locally (with more resources), then push to Railway:

```bash
# Build locally
docker build -t keycloak-custom:latest ./keycloak

# Tag and push to Railway's registry (if available)
# Or use a container registry
```

### Verify Fix

After updating the Dockerfile:

1. **Redeploy Keycloak**:
   ```bash
   cd keycloak
   railway up
   ```

2. **Watch logs** - should see startup without "Killed":
   ```bash
   railway logs --service keycloak --follow
   ```

3. **Look for success messages**:
   ```
   Keycloak X.X.X started
   Listening on: http://0.0.0.0:8080
   ```

### When You Need the Build Step

Only rebuild if you're:
- Adding custom providers (JAR files)
- Enabling specific features at build time
- Customizing Keycloak's configuration

For basic OIDC authentication, **no build is needed** - the official image works with `start-dev` mode.

## Keycloak Still Crashing After Memory Reduction

### Symptoms

Even after setting `JAVA_OPTS_KC_HEAP=-XX:MaxRAMPercentage=40.0`, Keycloak still crashes:

```
/opt/keycloak/bin/kc.sh: line 179:    82 Killed
'java' ... '-XX:MaxRAMPercentage=40.0' ...
```

### Why This Happens

**Railway's free tier is insufficient for Keycloak**:
- Railway free tier: ~512MB-1GB total RAM
- Keycloak even at 40%: Needs ~200-400MB for heap + metaspace + OS overhead
- Total exceeds available memory → Still OOM kills

Keycloak is simply **too memory-intensive** for Railway's free tier, even with optimal memory settings.

### Solutions

#### Option 1: Upgrade Railway Plan (RECOMMENDED) ✅

**Upgrade to Railway Hobby or Pro tier** which provides:
- 2GB+ RAM (enough for Keycloak with default settings)
- Better for production workloads
- Can run Keycloak comfortably

**Confirmed**: Railway Hobby plan works perfectly with Keycloak

**Cost**: ~$5-20/month depending on usage

#### Option 2: Use External Keycloak

Deploy Keycloak elsewhere:
1. **Railway project** (separate from deploy_test)
2. **Dedicated VPS** (DigitalOcean, Linode, etc.)
3. **Cloud managed service** (AWS Cognito, Auth0, etc.)
4. **Shared Keycloak instance** for testing

Then point deploy_test's gateway to the external Keycloak URL.

#### Option 3: Use a Lighter OIDC Provider

For testing, consider lighter alternatives:
- **Simple Keycloak replacement** services
- **Cloud-based auth** (Auth0, Firebase Auth, etc.)
- **Django OAuth Toolkit** (if only need basic OIDC)

#### Option 4: Disable Keycloak in deploy_test

For initial testing, skip authentication:
- Remove keycloak service
- Configure gateways/frontends to bypass auth
- Add Keycloak later when upgrading to Pro tier

### Recommendation

For `deploy_test`:
- **Option 1**: Upgrade Railway to Pro tier if you specifically need Keycloak
- **Option 4**: Remove Keycloak from deploy_test, focus on testing the core services (frontend, gateway, postgres) first
- When ready for production: Use separate Keycloak instance or Railway Pro tier

**Keycloak is not suitable for Railway's free tier** - this is a platform limitation, not a configuration issue.

---

**Last Updated**: After fixing port configuration issue
**Status**: Gateway should now handle Railway's dynamic PORT correctly

