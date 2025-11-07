# Debug 502 Bad Gateway Error

## Quick Diagnosis Steps

### Step 1: Check if Frontend Service is Running

```bash
# Check all service status
railway status

# Check frontend logs
railway logs --service frontend --tail 50
```

**Look for:**
- Is frontend service showing as "Running"?
- Any errors in frontend logs?
- Is it listening on port 3000?

### Step 2: Verify Service Names Match

The nginx.conf references `frontend:3000`. This MUST match your Railway service name exactly.

**Check in Railway Dashboard:**
1. Go to your project
2. Look at the service names
3. The service running the frontend code must be named exactly: `frontend`

**If your service has a different name** (e.g., `frontend-production`, `deploy-test-frontend`), you need to update nginx.conf:

```nginx
upstream frontend {
    server YOUR-ACTUAL-SERVICE-NAME:3000;
}
```

### Step 3: Check Frontend is Listening on Port 3000

The frontend server.js should be listening on port 3000 (or PORT env var).

**Check server.js:**
```javascript
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ Frontend server running on port ${PORT}`);
});
```

### Step 4: Test Frontend Health Check Directly

```bash
# If you can access Railway shell
railway shell --service frontend

# Then test from inside
curl http://localhost:3000/health
```

## Common Causes & Solutions

### Cause 1: Frontend Service Not Deployed

**Symptom:** Gateway is running but frontend isn't

**Solution:**
```bash
cd frontend
railway up
```

### Cause 2: Service Name Mismatch

**Symptom:** nginx can't resolve "frontend"

**Solution:** Update nginx.conf with actual Railway service name

**Find your service name:**
```bash
railway status
# Look for the service running frontend code
```

**Update gateway/nginx.conf:**
```nginx
upstream frontend {
    server YOUR-ACTUAL-SERVICE-NAME:3000;
}
```

### Cause 3: Frontend Not Listening on Correct Port

**Symptom:** Frontend is running but not accepting connections

**Solution:** Ensure frontend listens on `0.0.0.0` not just `localhost`:

```javascript
// Good - listens on all interfaces
app.listen(PORT, '0.0.0.0', callback);

// Bad - only listens on localhost
app.listen(PORT, 'localhost', callback);
```

### Cause 4: Frontend Service Crashed

**Symptom:** Frontend was running but crashed

**Solution:**
```bash
# Check logs for errors
railway logs --service frontend --tail 100

# Look for:
# - npm install errors
# - Missing dependencies
# - Runtime errors
# - Port binding errors
```

### Cause 5: Services in Different Projects

**Symptom:** Services can't communicate

**Solution:** Ensure both gateway and frontend are in the SAME Railway project

## Step-by-Step Fix

### Fix 1: Verify Frontend Service Name

```bash
# List all services in your project
railway status

# Output should show something like:
# ✓ gateway: Running
# ✓ frontend: Running
# ✓ postgres: Running
```

If your frontend service has a different name, update `gateway/nginx.conf`:

```nginx
upstream frontend {
    server <ACTUAL-SERVICE-NAME>:3000;
}
```

Then redeploy gateway:
```bash
cd gateway
railway up
```

### Fix 2: Ensure Frontend is Running

```bash
# Check frontend status
railway logs --service frontend

# Should see:
# "✓ Frontend server running on port 3000"
# "✓ Health check: http://localhost:3000/health"
```

If not running:
```bash
cd frontend
railway up
```

### Fix 3: Add Resolver to nginx.conf

Railway's internal DNS might need explicit resolver configuration.

**Update gateway/nginx.conf** - add this in the `http` block:

```nginx
http {
    # ... existing config ...
    
    # Add Railway's internal DNS resolver
    resolver 127.0.0.11 valid=30s ipv6=off;
    
    # ... rest of config ...
}
```

### Fix 4: Use Private Networking URL

Railway provides private networking URLs for services. Instead of using service name, use the private URL.

**Find private URL:**
1. Go to Railway dashboard
2. Click on frontend service
3. Go to "Settings" → "Networking"
4. Copy the "Private Networking" URL (e.g., `frontend.railway.internal:3000`)

**Update gateway/nginx.conf:**
```nginx
upstream frontend {
    server frontend.railway.internal:3000;
}
```

## Testing Checklist

- [ ] Frontend service is deployed and running
- [ ] Frontend service name matches nginx.conf
- [ ] Frontend logs show "server running on port 3000"
- [ ] Gateway service is deployed and running
- [ ] Gateway logs show no DNS resolution errors
- [ ] Both services are in the same Railway project
- [ ] Gateway health check works: `/health` returns "Gateway healthy"

## Advanced Debugging

### Test from Gateway Container

```bash
# Access gateway shell
railway shell --service gateway

# Try to reach frontend
wget -O- http://frontend:3000/health
# or
curl http://frontend:3000/health

# If this fails, it's a networking/DNS issue
# If this works, it's an nginx config issue
```

### Check nginx Error Logs

```bash
# View gateway logs
railway logs --service gateway --tail 200

# Look for errors like:
# "no resolver defined to resolve frontend"
# "frontend could not be resolved"
# "connect() failed (111: Connection refused)"
# "upstream timed out"
```

### Verify Port Binding

```bash
# In frontend logs, verify:
railway logs --service frontend

# Should see:
# "Frontend server running on port 3000"
# NOT "EADDRINUSE" or "port already in use"
```

## Quick Fix Script

Here's what to check in order:

```bash
# 1. Check both services are running
railway status

# 2. Check frontend logs
railway logs --service frontend --tail 20

# 3. Check gateway logs  
railway logs --service gateway --tail 20

# 4. Restart frontend
railway restart --service frontend

# 5. Wait 30 seconds, then restart gateway
sleep 30
railway restart --service gateway

# 6. Test
curl https://gateway-production-0504.up.railway.app/health
curl https://gateway-production-0504.up.railway.app/
```

## Most Likely Issue

Based on Railway's architecture, the most common cause is **service name mismatch**.

**ACTION:** Check your Railway dashboard and verify the exact name of your frontend service. If it's not exactly `frontend`, update the nginx.conf accordingly.

---

**Next Steps:**
1. Run `railway status` and share the output
2. Check frontend service name in Railway dashboard
3. Update nginx.conf if service name is different
4. Redeploy gateway service

