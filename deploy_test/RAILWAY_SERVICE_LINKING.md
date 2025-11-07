# Railway Service Linking Issue

## The Problem

From your logs:
```
✓ Frontend server running on port 3000  ← Frontend is running fine
sending signal SIGTERM to container     ← Railway is killing it
upstream timed out (110: Connection timed out)  ← Gateway can't reach it
```

The gateway can resolve the frontend's IP address but **times out** trying to connect. This means:
- ✅ DNS is working (it found the IP)
- ✅ Frontend is running (we see it start)
- ❌ Network connection is blocked/timing out
- ❌ Frontend keeps restarting

## Root Cause

In Railway, services need to be **explicitly linked** to communicate via private networking. Without this link, Railway's firewall blocks the traffic.

## Solution: Link Services in Railway

### Option 1: Via Railway Dashboard (RECOMMENDED)

1. **Go to Gateway Service**:
   - Click on `gateway` service
   - Go to **Settings** tab
   - Scroll to **Service Variables** or **Dependencies**

2. **Add Service Reference**:
   - Look for "Service" or "Reference" section
   - Click "Add Reference"
   - Select `frontend` service
   - This will create a variable like `FRONTEND_URL`

3. **Or Link via Variables**:
   - In gateway service, add a variable
   - Click "Variable Reference"
   - Select `frontend` service
   - This creates the network link

### Option 2: Via Railway CLI

```bash
# Link frontend service to gateway
railway service link frontend --service gateway
```

### Option 3: Use Service Variables

In Railway dashboard for **gateway** service:

1. Add a new variable
2. Name it: `FRONTEND_SERVICE`
3. Value: Reference to `frontend` service (use the dropdown)
4. This creates the network link automatically

## Why Frontend Keeps Restarting

Railway is likely restarting frontend because:

1. **Health check failing**: Railway can't reach `/health` endpoint
2. **No incoming connections**: Railway thinks service is unhealthy
3. **Resource limits**: Service might be hitting memory/CPU limits

### Fix Health Check

Make sure Railway can reach the health endpoint. In Railway dashboard for **frontend**:

1. Go to **Settings** → **Deploy**
2. Check **Health Check Path**: Should be `/health`
3. Check **Health Check Timeout**: Increase to 300 seconds
4. **Health Check Protocol**: Should be HTTP

## Alternative: Use Railway's Service Discovery

Instead of hardcoding the service name, use Railway's provided variables:

### Update nginx.conf to use environment variable:

Create `nginx.conf.template`:
```nginx
upstream frontend_backend {
    server ${FRONTEND_HOST}:${FRONTEND_PORT};
    keepalive 32;
}
```

### Update gateway Dockerfile:

```dockerfile
FROM nginx

COPY nginx.conf.template /etc/nginx/nginx.conf.template
COPY start.sh /start.sh
RUN chmod +x /start.sh

CMD ["/start.sh"]
```

### Update start.sh:

```bash
#!/bin/sh
set -e

# Set defaults
export FRONTEND_HOST=${FRONTEND_HOST:-frontend.railway.internal}
export FRONTEND_PORT=${FRONTEND_PORT:-3000}

# Substitute environment variables
envsubst '${FRONTEND_HOST} ${FRONTEND_PORT}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Handle Railway PORT
if [ -n "$PORT" ]; then
    sed -i "s/listen 80;/listen $PORT;/g" /etc/nginx/nginx.conf
    sed -i "s/listen \[::\]:80;/listen [::]:$PORT;/g" /etc/nginx/nginx.conf
fi

nginx -t
exec nginx -g "daemon off;"
```

### Set variables in Railway (gateway service):

```
FRONTEND_HOST=frontend.railway.internal
FRONTEND_PORT=3000
```

## Quick Fix to Try First

### 1. Ensure Services Are in Same Project

Both `gateway` and `frontend` must be in the **same Railway project**.

### 2. Add Service Reference

In Railway dashboard:
- Gateway service → Variables → New Variable
- Create a variable that references the frontend service
- This establishes the network link

### 3. Check Health Check Settings

Frontend service → Settings:
- Health Check Path: `/health`
- Health Check Timeout: 300
- Restart Policy: On Failure

### 4. Increase Timeouts

In nginx.conf, increase timeouts:
```nginx
proxy_connect_timeout 120s;  # Was 60s
proxy_send_timeout 120s;
proxy_read_timeout 120s;
```

### 5. Restart in Order

```bash
# 1. Restart frontend first
railway restart --service frontend

# 2. Wait for it to be healthy (check logs)
railway logs --service frontend --follow
# Wait until you see "Frontend server running on port 3000"
# Press Ctrl+C

# 3. Then restart gateway
railway restart --service gateway

# 4. Check gateway logs
railway logs --service gateway --follow
```

## Verification

After linking services:

```bash
# Frontend should stay running (no SIGTERM)
railway logs --service frontend

# Gateway should connect successfully
railway logs --service gateway | grep "upstream"

# Test the endpoint
curl https://gateway-production-0504.up.railway.app/
```

## If Still Not Working

The issue might be that Railway requires services to be deployed from the same repository or explicitly linked. Try:

### Deploy as Monorepo

Instead of separate services, deploy from a single repository with multiple services defined.

### Or Use Railway's Service Groups

Group the services together in Railway dashboard so they can communicate.

---

**Most Likely Fix**: Add a service reference variable in the gateway service that points to the frontend service. This tells Railway to allow network traffic between them.

