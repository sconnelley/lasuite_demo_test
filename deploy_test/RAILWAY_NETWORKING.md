# Railway Networking Guide

## The Issue

Railway uses a specific internal networking setup that's different from standard Docker networking.

### What Didn't Work

❌ **Docker DNS Resolver** (`127.0.0.11`)
```nginx
resolver 127.0.0.11 valid=30s ipv6=off;
```
**Error**: `recv() failed (111: Connection refused) while resolving`

❌ **Simple Service Names** (`frontend:3000`)
```nginx
upstream frontend {
    server frontend:3000;
}
```
**Error**: DNS resolution fails or times out

### What Works

✅ **Railway Internal DNS** (`servicename.railway.internal`)
```nginx
upstream frontend_backend {
    server frontend.railway.internal:3000;
}
```

## Railway Service Discovery

Railway provides internal DNS for service-to-service communication using the format:

```
<service-name>.railway.internal:<port>
```

### Examples

If your services are named:
- `gateway` → `gateway.railway.internal`
- `frontend` → `frontend.railway.internal`
- `backend` → `backend.railway.internal`
- `postgres` → `postgres.railway.internal`

### In nginx.conf

```nginx
http {
    # Define upstream with Railway's internal DNS
    upstream frontend_backend {
        server frontend.railway.internal:3000;
        keepalive 32;  # Connection pooling
    }
    
    server {
        location / {
            proxy_pass http://frontend_backend;
            
            # Important for keep-alive
            proxy_http_version 1.1;
            proxy_set_header Connection "";
        }
    }
}
```

## Important Notes

### 1. No Custom DNS Resolver Needed

Railway handles DNS internally. Don't add:
```nginx
resolver 127.0.0.11;  # ❌ Don't use this
```

### 2. Service Names Must Match

The service name in the URL must match **exactly** what you see in Railway dashboard:

**Check your service name:**
```bash
railway status
```

If your service is named `frontend-production`, use:
```nginx
server frontend-production.railway.internal:3000;
```

### 3. Use Upstream Blocks

For better performance and connection pooling:

```nginx
# Good - uses connection pooling
upstream frontend_backend {
    server frontend.railway.internal:3000;
    keepalive 32;
}

proxy_pass http://frontend_backend;
```

### 4. Keep-Alive Connections

Enable HTTP/1.1 keep-alive for better performance:

```nginx
proxy_http_version 1.1;
proxy_set_header Connection "";
```

## Testing Service Discovery

### From Gateway Container

```bash
# Access gateway shell
railway shell --service gateway

# Test DNS resolution
nslookup frontend.railway.internal

# Test connection
curl http://frontend.railway.internal:3000/health

# Test with wget
wget -O- http://frontend.railway.internal:3000/health
```

### From Any Service

Railway's internal DNS works from any service to any other service in the same project:

```bash
# From backend to frontend
curl http://frontend.railway.internal:3000

# From frontend to backend
curl http://backend.railway.internal:8000

# From any service to postgres
psql postgresql://user:pass@postgres.railway.internal:5432/dbname
```

## Common Patterns

### Nginx Reverse Proxy

```nginx
upstream app_backend {
    server backend.railway.internal:8000;
    keepalive 32;
}

upstream app_frontend {
    server frontend.railway.internal:3000;
    keepalive 32;
}

server {
    location /api/ {
        proxy_pass http://app_backend/api/;
    }
    
    location / {
        proxy_pass http://app_frontend;
    }
}
```

### Node.js Backend Connecting to Database

```javascript
const DATABASE_URL = process.env.DATABASE_URL || 
  'postgresql://user:pass@postgres.railway.internal:5432/dbname';
```

### Python/Django Backend

```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'HOST': 'postgres.railway.internal',
        'PORT': '5432',
        'NAME': 'dbname',
        'USER': 'user',
        'PASSWORD': 'password',
    }
}
```

## Environment Variables

Railway automatically provides some networking variables:

- `RAILWAY_PRIVATE_DOMAIN` - Your service's private domain
- `RAILWAY_PUBLIC_DOMAIN` - Your service's public domain (if exposed)
- `PORT` - The port your service should listen on

### Using in nginx

You can use environment variables in nginx with `envsubst`:

```nginx
# nginx.conf.template
upstream frontend_backend {
    server ${FRONTEND_SERVICE}.railway.internal:3000;
}
```

```bash
# In Dockerfile or start script
envsubst < nginx.conf.template > /etc/nginx/nginx.conf
nginx -g "daemon off;"
```

## Troubleshooting

### DNS Resolution Fails

**Symptom**: `could not be resolved`

**Solutions**:
1. Check service name matches exactly (case-sensitive)
2. Ensure both services are in same Railway project
3. Use `.railway.internal` suffix
4. Don't add custom DNS resolvers

### Connection Refused

**Symptom**: `connect() failed (111: Connection refused)`

**Solutions**:
1. Verify target service is running
2. Check target service is listening on correct port
3. Ensure target service listens on `0.0.0.0` not `localhost`
4. Check target service logs for errors

### Timeout

**Symptom**: `upstream timed out`

**Solutions**:
1. Increase proxy timeouts
2. Check target service is responding
3. Verify network connectivity
4. Check for slow database queries

## Best Practices

### 1. Use Upstream Blocks

```nginx
# Good
upstream backend {
    server backend.railway.internal:8000;
    keepalive 32;
}

# Not as good
location / {
    proxy_pass http://backend.railway.internal:8000;
}
```

### 2. Enable Keep-Alive

```nginx
proxy_http_version 1.1;
proxy_set_header Connection "";
```

### 3. Set Appropriate Timeouts

```nginx
proxy_connect_timeout 60s;
proxy_send_timeout 60s;
proxy_read_timeout 60s;
```

### 4. Use Health Checks

Implement health check endpoints in all services:

```javascript
app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});
```

### 5. Log Errors

Enable detailed logging for debugging:

```nginx
error_log /var/log/nginx/error.log warn;
access_log /var/log/nginx/access.log;
```

## Summary

✅ **Use**: `servicename.railway.internal:port`  
❌ **Don't use**: Custom DNS resolvers  
❌ **Don't use**: Simple service names without `.railway.internal`  

Railway's internal networking is simple once you know the pattern. Always use the `.railway.internal` suffix for service-to-service communication.

---

**Updated**: After fixing DNS resolver issues
**Status**: Working configuration for Railway networking

