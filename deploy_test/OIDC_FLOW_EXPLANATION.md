# Why Backend Changes Are Needed for Prefixed Redirect URIs

## The OIDC Flow

### Login Flow (Authorization Code Flow)

```
1. User clicks "Login" on /drive/
   ↓
2. Frontend calls: GET /api/v1.0/authenticate/
   ↓
3. Backend receives request
   ↓
4. Backend constructs authorization URL:
   https://keycloak/auth/realms/lasuite/protocol/openid-connect/auth?
     client_id=drive&
     redirect_uri=/api/v1.0/callback/&    ← BACKEND CONSTRUCTS THIS
     response_type=code&
     state=...
   ↓
5. Backend redirects user to Keycloak (HTTP 302)
   ↓
6. User authenticates with Keycloak
   ↓
7. Keycloak redirects user back to redirect_uri:
   GET /api/v1.0/callback/?code=...&state=...
   ↓
8. Gateway receives request
   ↓
9. Gateway routes to drive-backend
   ↓
10. Backend exchanges code for tokens
```

### Logout Flow

```
1. User clicks "Logout"
   ↓
2. Frontend calls: POST /api/v1.0/logout/
   ↓
3. Backend receives request
   ↓
4. Backend constructs logout URL:
   https://keycloak/auth/realms/lasuite/protocol/openid-connect/logout?
     id_token_hint=...&
     post_logout_redirect_uri=/api/v1.0/logout-callback/&    ← BACKEND CONSTRUCTS THIS
     state=...
   ↓
5. Backend redirects user to Keycloak (HTTP 302)
   ↓
6. Keycloak logs out user
   ↓
7. Keycloak redirects user back to post_logout_redirect_uri:
   GET /api/v1.0/logout-callback/?state=...
   ↓
8. Gateway receives request
   ↓
9. Gateway routes to drive-backend
```

## The Problem

**Key Point**: The backend constructs the `redirect_uri` and `post_logout_redirect_uri` parameters **before** sending them to Keycloak.

### What You're Asking

> "Can we configure Keycloak to accept `/api/v1.0/drive/callback/*` and `/api/v1.0/docs/callback/*`, then have Nginx route them correctly?"

**Answer**: Yes, Keycloak can accept those URLs, **BUT** the backend will never send them!

### Why It Doesn't Work

1. **Backend constructs the redirect URI**:
   ```python
   # In mozilla-django-oidc or lasuite.oidc_login
   reverse_url = reverse("oidc_authentication_callback")  
   # Returns: "/api/v1.0/callback/"
   
   redirect_uri = absolutify(request, reverse_url)
   # Returns: "https://gateway-domain/api/v1.0/callback/"
   ```

2. **Backend sends this to Keycloak**:
   ```
   https://keycloak/auth?...&redirect_uri=https://gateway-domain/api/v1.0/callback/&...
   ```

3. **Keycloak checks**: "Is `https://gateway-domain/api/v1.0/callback/` in my allowed redirect URIs?"
   - If you configure Keycloak with `/api/v1.0/drive/callback/*` → **Keycloak rejects it!**
   - The URL doesn't match the pattern

4. **Even if you configure Keycloak with both patterns**:
   - Keycloak accepts: `/api/v1.0/callback/*` AND `/api/v1.0/drive/callback/*`
   - User authenticates successfully
   - Keycloak redirects to: `/api/v1.0/callback/` (what backend sent)
   - Gateway receives: `/api/v1.0/callback/` (not `/api/v1.0/drive/callback/`)
   - **Gateway can't tell if it's Drive or Docs** - we're back to referer/cookie routing!

## The Solution: Make Backend Send Prefixed URLs

### Option 1: Backend Code Changes (What We Implemented)

Modify the backend to prepend the prefix when constructing redirect URIs:

```python
# Before (what backend normally does)
redirect_uri = "/api/v1.0/callback/"

# After (with our changes)
callback_prefix = settings.OIDC_CALLBACK_PREFIX  # "drive" or "docs"
redirect_uri = f"/api/v1.0/{callback_prefix}/callback/"
```

**Flow with this change**:

1. Backend constructs: `redirect_uri=/api/v1.0/drive/callback/`
2. Backend sends to Keycloak: `...&redirect_uri=https://gateway-domain/api/v1.0/drive/callback/&...`
3. Keycloak checks: "Is `/api/v1.0/drive/callback/*` allowed?" → **Yes!**
4. Keycloak redirects to: `/api/v1.0/drive/callback/`
5. Gateway receives: `/api/v1.0/drive/callback/`
6. Gateway routes based on path prefix → `drive-backend` ✅

### Option 2: Gateway Rewrites Redirect URI (Complex)

**Could we intercept the authorization request in the gateway and rewrite the redirect_uri parameter?**

**Technically Yes, but Complex**:

1. Gateway receives: `GET /auth/realms/lasuite/protocol/openid-connect/auth?redirect_uri=/api/v1.0/callback/&...`
2. Gateway detects: "This came from drive-backend" (how? referer? header?)
3. Gateway rewrites query string: `redirect_uri=/api/v1.0/drive/callback/`
4. Gateway forwards to Keycloak

**Problems**:
- **Query string manipulation in Nginx is complex** (requires Lua or careful regex)
- **How does gateway know which backend sent it?** (referer/cookie - same problem!)
- **URL encoding issues** (`redirect_uri` is URL-encoded)
- **Error-prone and hard to debug**

### Option 3: Use Different OIDC Endpoints Per App

**Could we have separate Keycloak endpoints for each app?**

- `/auth/drive/...` → Keycloak realm configured for Drive
- `/auth/docs/...` → Keycloak realm configured for Docs

**Problems**:
- Requires separate Keycloak realms or clients anyway
- Gateway still needs to route based on path
- More complex Keycloak configuration

## Why Backend Changes Are The Right Solution

1. **Single Source of Truth**: The backend knows which app it is (via environment variable)
2. **Clean Separation**: Each backend sends the correct redirect URI for its app
3. **Simple Gateway**: Gateway just routes based on path prefix (no referer/cookie checks)
4. **Maintainable**: Clear and easy to understand
5. **No Query String Manipulation**: Backend constructs the correct URL from the start

## Visual Comparison

### Scenario: What You're Asking For

```
User clicks Login on /drive/
  ↓
Frontend → Gateway → drive-backend: GET /api/v1.0/authenticate/
  ↓
Backend constructs: redirect_uri=/api/v1.0/callback/  ← BACKEND CREATES THIS
  ↓
Backend redirects: 302 → https://keycloak/auth?...&redirect_uri=/api/v1.0/callback/&...
  ↓
Gateway receives redirect (from backend to keycloak)
  ↓
Gateway could rewrite: redirect_uri=/api/v1.0/drive/callback/  ← BUT HOW DOES GATEWAY KNOW IT'S DRIVE?
  ↓
Keycloak receives: ...&redirect_uri=/api/v1.0/drive/callback/&...
  ↓
Keycloak checks: Is /api/v1.0/drive/callback/* allowed? → Yes! ✅
  ↓
Keycloak redirects: 302 → https://gateway/api/v1.0/drive/callback/?code=...
  ↓
Gateway routes: /api/v1.0/drive/callback/ → drive-backend ✅
```

**The Problem**: Step 4 - How does the gateway know this request came from Drive and should be rewritten to `/drive/`?

**Options**:
1. Check referer header? → Referer might be `/drive/` but could be unreliable
2. Check cookie? → User might not have a cookie yet (they're logging in!)
3. Add custom header? → Requires backend changes anyway
4. Check which backend sent it? → Gateway needs to track which backend it routed to

**All of these bring back the complexity we're trying to avoid!**

### Scenario: What We Implemented (Backend Changes)

```
User clicks Login on /drive/
  ↓
Frontend → Gateway → drive-backend: GET /api/v1.0/authenticate/
  ↓
Backend constructs: redirect_uri=/api/v1.0/drive/callback/  ← BACKEND KNOWS IT'S DRIVE!
  ↓
Backend redirects: 302 → https://keycloak/auth?...&redirect_uri=/api/v1.0/drive/callback/&...
  ↓
Gateway forwards to Keycloak (no rewriting needed)
  ↓
Keycloak receives: ...&redirect_uri=/api/v1.0/drive/callback/&...
  ↓
Keycloak checks: Is /api/v1.0/drive/callback/* allowed? → Yes! ✅
  ↓
Keycloak redirects: 302 → https://gateway/api/v1.0/drive/callback/?code=...
  ↓
Gateway routes: /api/v1.0/drive/callback/ → drive-backend ✅
```

**Key Difference**: Backend constructs the correct URL from the start. No gateway rewriting needed!

## Summary

**You asked**: "Can we configure Keycloak with prefixed redirect URIs and route with Nginx?"

**Answer**: 
- ✅ Keycloak can accept prefixed redirect URIs
- ✅ Nginx can route based on path prefix
- ❌ **But the backend won't send those prefixed URLs unless we modify the backend code**

The backend constructs the redirect URI **before** it goes to Keycloak. Even if Keycloak accepts `/api/v1.0/drive/callback/*`, the backend will never send that URL - it will always send `/api/v1.0/callback/`.

**That's why we need the backend code changes** - to make the backend construct the correct prefixed redirect URI that matches what Keycloak expects and what the gateway can route.

### Why Gateway Rewriting Doesn't Solve It

If we try to rewrite in the gateway:
- **Problem 1**: How does gateway know which app (Drive vs Docs)?
  - Can't check referer reliably (might be from Keycloak)
  - Can't check cookie (user is logging in, no session yet)
  - Would need custom header or other mechanism → requires backend changes anyway!

- **Problem 2**: Query string rewriting is complex
  - Nginx doesn't have easy query string manipulation
  - Requires Lua or complex regex patterns
  - Error-prone and hard to debug

- **Problem 3**: Doesn't solve the root issue
  - We still need a way to identify which backend sent the request
  - That identification mechanism is the same complexity we're avoiding

**Conclusion**: It's simpler and cleaner to have the backend construct the correct URL from the start, rather than trying to rewrite it in the gateway.

