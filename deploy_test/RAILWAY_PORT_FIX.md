# Railway Port Issue - Quick Fix

## The Problem

From the logs:
```
upstream: "http://[fd12:af4d:8b85:1:2000:6:8148:f3a]:80/"
```

nginx is trying to connect to port 80 (default HTTP port), but the frontend service is listening on a different port (whatever Railway's PORT environment variable is set to).

## Solution Options

### Option 1: Check Frontend's Actual Port (RECOMMENDED)

```bash
# Check what PORT Railway assigned to frontend
railway variables --service frontend | grep PORT

# Check frontend logs to see what port it's listening on
railway logs --service frontend | grep "running on port"
```

Once you know the port (let's say it's 3000), update nginx.conf:

```nginx
upstream frontend_backend {
    server frontend.railway.internal:3000;  # Use the actual port
    keepalive 32;
}
```

### Option 2: Use Railway's Service Reference

Railway might provide a service reference URL. Check in Railway dashboard:

1. Go to frontend service
2. Settings → Networking
3. Look for "Private Networking" URL
4. It might show something like `frontend.railway.internal:XXXX`

### Option 3: Set Fixed PORT for Frontend

Make frontend always listen on port 3000:

**In Railway dashboard:**
1. Go to frontend service
2. Variables tab
3. Add: `PORT=3000`

**Then update nginx.conf:**
```nginx
upstream frontend_backend {
    server frontend.railway.internal:3000;
    keepalive 32;
}
```

## Quick Diagnostic

Run these commands to diagnose:

```bash
# 1. Check frontend environment variables
railway variables --service frontend

# 2. Check frontend logs for startup message
railway logs --service frontend --tail 50 | grep "port"

# 3. Check if frontend is actually running
railway status
```

## Most Likely Fix

Based on your setup, the frontend is probably listening on port 3000 (the default in server.js). Let's explicitly set it:

1. **Set PORT variable in Railway:**
   - Frontend service → Variables → Add `PORT=3000`

2. **Update nginx.conf:**
```nginx
upstream frontend_backend {
    server frontend.railway.internal:3000;
    keepalive 32;
}
```

3. **Redeploy both services:**
```bash
# Restart frontend with new PORT variable
railway restart --service frontend

# Wait for it to start, then redeploy gateway
sleep 10
cd gateway
railway up
```

## What's Happening

1. Railway assigns a dynamic PORT to each service
2. Your frontend uses `process.env.PORT || 3000`
3. nginx needs to know this port to connect
4. Without specifying port, nginx defaults to port 80
5. Frontend isn't listening on port 80 → Connection Refused

## Verification

After applying the fix:

```bash
# Should see frontend listening on correct port
railway logs --service frontend | grep "Frontend server running"

# Should see successful proxy connections
railway logs --service gateway | grep "upstream"

# Test the endpoint
curl https://gateway-production-0504.up.railway.app/
```

