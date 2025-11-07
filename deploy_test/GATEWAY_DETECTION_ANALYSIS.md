# Gateway Detection Analysis: Can We Detect App from redirect_uri?

## The User's Question

> "Wouldn't the gateway know by looking at the path of the URI? Drive redirect_uri has 'drive' in it and docs redirect_uri has 'docs' in it."

## Current Situation (Without Backend Changes)

### What Backend Currently Constructs

```python
# In mozilla-django-oidc or lasuite.oidc_login
reverse_url = reverse("oidc_authentication_callback")
# Returns: "/api/v1.0/callback/"  ← NO PREFIX!

redirect_uri = absolutify(request, reverse_url)
# Returns: "https://gateway-domain/api/v1.0/callback/"  ← NO "drive" or "docs"!
```

### What Backend Sends to Keycloak

```
GET /auth/realms/lasuite/protocol/openid-connect/auth?
  client_id=drive&
  redirect_uri=https://gateway-domain/api/v1.0/callback/&  ← NO PREFIX!
  response_type=code&
  state=...
```

**The Problem**: The redirect_uri doesn't contain "drive" or "docs" - it's just `/api/v1.0/callback/`!

## If We Configure Keycloak with Prefixed URLs

### Keycloak Configuration

```
Valid redirect URIs:
- https://gateway-domain/api/v1.0/drive/callback/*
- https://gateway-domain/api/v1.0/docs/callback/*
```

### What Happens

1. **Backend sends**: `redirect_uri=https://gateway-domain/api/v1.0/callback/`
2. **Keycloak receives**: `redirect_uri=https://gateway-domain/api/v1.0/callback/`
3. **Keycloak checks**: "Is `https://gateway-domain/api/v1.0/callback/` in my allowed list?"
   - Allowed: `/api/v1.0/drive/callback/*` and `/api/v1.0/docs/callback/*`
   - Received: `/api/v1.0/callback/`
   - **Result: ❌ REJECTED!** Keycloak rejects the authentication request!

**Keycloak will reject the request because the redirect_uri doesn't match any allowed pattern!**

## The User's Insight: Could Gateway Detect and Rewrite?

### Scenario: Gateway Intercepts and Detects

```
1. User clicks Login on /drive/
   ↓
2. Frontend → Gateway → drive-backend: GET /api/v1.0/authenticate/
   ↓
3. Backend constructs: redirect_uri=/api/v1.0/callback/  ← NO PREFIX
   ↓
4. Backend redirects: 302 → https://keycloak/auth?...&redirect_uri=/api/v1.0/callback/&...
   ↓
5. Gateway intercepts this redirect
   ↓
6. Gateway parses query string: redirect_uri=/api/v1.0/callback/
   ↓
7. Gateway detects: "This request came from /drive/ frontend"
   ↓
8. Gateway rewrites: redirect_uri=/api/v1.0/drive/callback/
   ↓
9. Gateway forwards to Keycloak: ...&redirect_uri=/api/v1.0/drive/callback/&...
   ↓
10. Keycloak checks: Is /api/v1.0/drive/callback/* allowed? → Yes! ✅
   ↓
11. Keycloak redirects: 302 → https://gateway/api/v1.0/drive/callback/?code=...
   ↓
12. Gateway routes: /api/v1.0/drive/callback/ → drive-backend ✅
```

### The Detection Problem

**Step 7**: How does the gateway know "This request came from /drive/ frontend"?

**Option A: Check the Referer Header**
```nginx
# In gateway
location /auth/ {
    # Check referer
    if ($http_referer ~ "/drive/") {
        # Rewrite redirect_uri to include /drive/
    }
}
```

**Problems**:
- Referer might be missing (some browsers/privacy settings)
- Referer might be from Keycloak (if user is already in the flow)
- Referer might be unreliable

**Option B: Check the Request Path**
```nginx
# The authenticate request comes from /api/v1.0/authenticate/
# But we don't know if it's Drive or Docs from that path alone
# We'd need /api/v1.0/drive/authenticate/ or /api/v1.0/docs/authenticate/
```

**But wait!** If the frontend calls `/api/v1.0/drive/authenticate/`, then:
- Gateway can detect it's Drive from the path
- Gateway routes to drive-backend
- Gateway can also rewrite the redirect_uri in the response

**This is actually feasible!** But it requires:
1. Frontend to use prefixed API paths (`/api/v1.0/drive/...`)
2. Gateway to detect the prefix from the request path
3. Gateway to rewrite the redirect_uri in the response

## Comparison: Two Approaches

### Approach 1: Backend Constructs Prefixed URLs (What We Implemented)

**Pros**:
- ✅ Backend knows which app it is (via env var)
- ✅ Gateway just routes (no rewriting needed)
- ✅ Simple and clear
- ✅ No gateway complexity

**Cons**:
- ❌ Requires backend code changes

### Approach 2: Gateway Detects and Rewrites (What User Is Asking About)

**Pros**:
- ✅ No backend code changes needed
- ✅ Gateway handles all routing logic

**Cons**:
- ❌ Requires frontend to use prefixed API paths (`/api/v1.0/drive/...`)
- ❌ Gateway needs to rewrite redirect_uri in query string (complex)
- ❌ Gateway needs to detect which app (from request path or referer)
- ❌ More complex gateway configuration
- ❌ Error-prone (query string manipulation)

## Can We Do Approach 2?

**Yes, but it's more complex:**

```nginx
location /auth/ {
    # Detect which app based on referer or request origin
    set $app_prefix "";
    
    # Check if request came from /drive/ frontend
    if ($http_referer ~ "/drive/") {
        set $app_prefix "drive";
    }
    
    # Check if request came from /docs/ frontend
    if ($http_referer ~ "/docs/") {
        set $app_prefix "docs";
    }
    
    # If we detected an app, rewrite redirect_uri
    if ($app_prefix != "" && $args ~ redirect_uri=([^&]*)/api/v1\.0/callback/) {
        # Rewrite: /api/v1.0/callback/ → /api/v1.0/{app_prefix}/callback/
        set $args $args&redirect_uri_new=/api/v1.0/$app_prefix/callback/;
        # ... complex query string manipulation ...
    }
    
    proxy_pass http://keycloak.railway.internal:8080/;
}
```

**Problems**:
1. Nginx query string manipulation is very complex
2. Referer might be unreliable
3. Need to handle URL encoding
4. Hard to debug

## Better Alternative: Use Prefixed Request Paths

If we use prefixed API paths in the frontend:
- Frontend calls: `/api/v1.0/drive/authenticate/`
- Gateway routes: `/api/v1.0/drive/authenticate/` → `drive-backend`
- Backend receives: `/api/v1.0/authenticate/` (gateway strips prefix)
- Backend constructs: `redirect_uri=/api/v1.0/callback/` (no prefix)
- **Gateway can detect from the original request path** that it's Drive
- Gateway rewrites redirect_uri in the response

But this still requires:
- Frontend to use prefixed paths (same as our approach)
- Gateway to rewrite redirect_uri (complex)

## The Real Solution: Prefixed Request Paths

**You're absolutely right!** If the frontend uses prefixed API paths, the gateway can detect which app it is from the request path itself:

### Scenario: Frontend Uses Prefixed Paths

```
1. User clicks Login on /drive/
   ↓
2. Frontend calls: GET /api/v1.0/drive/authenticate/  ← HAS /drive/ PREFIX!
   ↓
3. Gateway receives: /api/v1.0/drive/authenticate/
   ↓
4. Gateway detects: "This has /drive/ in the path, so it's Drive"
   ↓
5. Gateway routes to drive-backend, strips prefix: /api/v1.0/authenticate/
   ↓
6. Backend receives: /api/v1.0/authenticate/
   ↓
7. Backend constructs: redirect_uri=/api/v1.0/callback/  ← NO PREFIX
   ↓
8. Backend redirects: 302 → https://keycloak/auth?...&redirect_uri=/api/v1.0/callback/&...
   ↓
9. Gateway intercepts redirect response
   ↓
10. Gateway detects: "This came from /drive/authenticate/ request, so add /drive/ prefix"
   ↓
11. Gateway rewrites: redirect_uri=/api/v1.0/drive/callback/
   ↓
12. Gateway forwards to Keycloak: ...&redirect_uri=/api/v1.0/drive/callback/&...
   ↓
13. Keycloak checks: Is /api/v1.0/drive/callback/* allowed? → Yes! ✅
   ↓
14. Keycloak redirects: 302 → https://gateway/api/v1.0/drive/callback/?code=...
   ↓
15. Gateway routes: /api/v1.0/drive/callback/ → drive-backend ✅
```

**This would work!** But it requires:
1. Frontend to use prefixed paths (`/api/v1.0/drive/...`) ✅ (needed anyway for routing)
2. Gateway to track which app the request came from
3. Gateway to rewrite redirect_uri in the redirect response (complex)

## Comparison: Two Approaches

### Approach 1: Backend Constructs Prefixed URLs ✅ (What We Implemented)

**Requirements**:
- Backend code changes (add `OIDC_CALLBACK_PREFIX` support)
- Frontend uses prefixed paths (`/api/v1.0/drive/...`)
- Gateway just routes (simple)

**Flow**:
- Frontend calls `/api/v1.0/drive/authenticate/`
- Gateway routes to drive-backend (strips prefix)
- Backend constructs `redirect_uri=/api/v1.0/drive/callback/` (with prefix!)
- Gateway forwards to Keycloak (no rewriting needed)
- Keycloak redirects to `/api/v1.0/drive/callback/`
- Gateway routes to drive-backend ✅

### Approach 2: Gateway Rewrites redirect_uri ⚠️ (What You're Suggesting)

**Requirements**:
- No backend code changes
- Frontend uses prefixed paths (`/api/v1.0/drive/...`)
- Gateway detects app from request path
- Gateway rewrites redirect_uri in redirect response (complex!)

**Flow**:
- Frontend calls `/api/v1.0/drive/authenticate/`
- Gateway routes to drive-backend (strips prefix, remembers it's Drive)
- Backend constructs `redirect_uri=/api/v1.0/callback/` (no prefix)
- Gateway intercepts redirect, rewrites to `/api/v1.0/drive/callback/`
- Gateway forwards to Keycloak
- Keycloak redirects to `/api/v1.0/drive/callback/`
- Gateway routes to drive-backend ✅

## Why Approach 1 is Better

**Approach 2 (Gateway Rewriting) Issues**:

1. **Gateway needs to track request context**:
   - When gateway receives `/api/v1.0/drive/authenticate/`, it needs to remember "this is Drive"
   - When backend sends redirect response, gateway needs to know "this redirect came from Drive"
   - Requires state management or complex request tracking

2. **Query string rewriting is complex**:
   ```nginx
   # Need to parse and rewrite redirect_uri in query string
   # This is non-trivial in Nginx without Lua
   if ($args ~ redirect_uri=([^&]*)/api/v1\.0/callback/) {
       # Extract and rewrite - complex regex manipulation
   }
   ```

3. **Redirect response handling**:
   - Gateway receives HTTP 302 redirect from backend
   - Gateway needs to parse Location header or query string
   - Gateway needs to rewrite it
   - Gateway needs to forward rewritten redirect to Keycloak
   - This is more complex than just forwarding

**Approach 1 (Backend Changes) Benefits**:

1. ✅ Backend constructs correct URL from start (no rewriting needed)
2. ✅ Gateway just routes (no state tracking)
3. ✅ Simpler and more maintainable
4. ✅ Clear separation of concerns

## Conclusion

**You're right**: If the frontend uses prefixed paths (`/api/v1.0/drive/...`), the gateway can detect which app it is from the request path.

**And yes**: The gateway could theoretically rewrite the redirect_uri in the authorization response.

**However**, having the backend construct the correct URL from the start is:
- Simpler (no gateway rewriting logic)
- More maintainable (clear and straightforward)
- More reliable (no complex query string manipulation)

**Both approaches work**, but backend changes are cleaner. If you really want to avoid backend changes, gateway rewriting is possible but adds complexity.

The key insight: **Both approaches require frontend to use prefixed paths anyway** (`/api/v1.0/drive/...`), so the frontend change is needed regardless. The question is just: where do we add the prefix to the redirect_uri - in the backend (simple) or in the gateway (complex)?

