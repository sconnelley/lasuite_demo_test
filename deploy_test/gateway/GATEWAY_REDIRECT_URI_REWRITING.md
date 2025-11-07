# Gateway-Based Redirect URI Rewriting (No Backend Changes)

You're absolutely right! We CAN configure different redirect URIs in Keycloak and rewrite them in the gateway. This approach avoids backend code changes.

## The Problem

The backend constructs the redirect URI when initiating OIDC login:

1. User clicks login → Frontend calls `/api/v1.0/authenticate/`
2. Backend receives request → Uses `reverse('oidc_authentication_callback')` → Gets `/api/v1.0/callback/`
3. Backend constructs: `https://keycloak/auth?redirect_uri=/api/v1.0/callback/&client_id=...`
4. Backend redirects user to Keycloak with `redirect_uri=/api/v1.0/callback/`
5. Keycloak authenticates → Redirects back to `/api/v1.0/callback/`

Even if Keycloak accepts `/api/v1.0/drive/callback/*`, the backend never sends that URL.

## The Solution: Gateway Rewriting

We can intercept the authorization request in the gateway and rewrite the `redirect_uri` parameter:

### Step 1: Configure Keycloak Clients

**Drive Client:**
- Valid redirect URIs: `https://gateway-production-0504.up.railway.app/api/v1.0/drive/callback/*`

**Docs Client:**
- Valid redirect URIs: `https://gateway-production-0504.up.railway.app/api/v1.0/docs/callback/*`

### Step 2: Gateway Rewrites redirect_uri

When the backend redirects to Keycloak (`/auth/realms/lasuite/protocol/openid-connect/auth?...`), the gateway can:

1. **Detect which backend** sent the request (based on the request path or referer)
2. **Rewrite the `redirect_uri` parameter** in the query string:
   - If request came from `drive-backend` → change `redirect_uri=/api/v1.0/callback/` to `redirect_uri=/api/v1.0/drive/callback/`
   - If request came from `docs-backend` → change `redirect_uri=/api/v1.0/callback/` to `redirect_uri=/api/v1.0/docs/callback/`
3. **Forward the rewritten request** to Keycloak
4. **Keycloak redirects back** to the prefixed callback URL
5. **Gateway routes** based on path prefix

## Implementation in Nginx

Here's how to implement this in Nginx:

```nginx
# Keycloak authentication endpoint
location /auth/ {
    # Check if this is an authorization request (contains redirect_uri)
    if ($args ~ redirect_uri=) {
        # Determine which backend sent this request
        # Option 1: Check referer
        set $rewrite_redirect_uri 0;
        if ($http_referer ~ "/docs/") {
            set $rewrite_redirect_uri 1;
            set $app_prefix "docs";
        }
        if ($http_referer ~ "/drive/") {
            set $rewrite_redirect_uri 1;
            set $app_prefix "drive";
        }
        
        # Option 2: Check cookie (more reliable)
        if ($cookie_docs_sessionid != "") {
            set $rewrite_redirect_uri 1;
            set $app_prefix "docs";
        }
        
        # Rewrite redirect_uri parameter if we detected the app
        if ($rewrite_redirect_uri = 1) {
            # Rewrite: redirect_uri=/api/v1.0/callback/ → redirect_uri=/api/v1.0/{app_prefix}/callback/
            rewrite ^(.*)redirect_uri=([^&]*)(.*)$ $1redirect_uri=/api/v1.0/$app_prefix/callback/$2$3? break;
        }
    }
    
    proxy_pass http://keycloak.railway.internal:8080/;
    # ... standard proxy headers ...
}
```

## Challenges with This Approach

1. **Query String Rewriting**: Nginx's `rewrite` directive works on URLs, but rewriting query parameters is tricky. We might need to use `set` with regex capture.

2. **URL Encoding**: The `redirect_uri` parameter is URL-encoded. We need to handle both encoded and unencoded versions.

3. **Detecting Backend**: We still need to determine which backend sent the request. Options:
   - Check referer (can be unreliable)
   - Check cookies (more reliable)
   - Use a custom header (requires backend changes)

4. **Multiple Query Parameters**: The authorization URL has many parameters (`client_id`, `response_type`, `scope`, `state`, `redirect_uri`, etc.). We need to rewrite only `redirect_uri` without breaking others.

## Better Approach: Use Lua Script or Nginx Plus

For complex query string rewriting, Nginx with Lua or Nginx Plus is better suited. However, we can use a workaround with `set` and regex:

```nginx
location /auth/ {
    # Extract redirect_uri from query string
    set $redirect_uri $arg_redirect_uri;
    
    # Determine app prefix
    set $app_prefix "";
    if ($http_referer ~ "/docs/") {
        set $app_prefix "docs";
    }
    if ($http_referer ~ "/drive/") {
        set $app_prefix "drive";
    }
    if ($cookie_docs_sessionid != "") {
        set $app_prefix "docs";
    }
    
    # If we have a prefix and redirect_uri contains /api/v1.0/callback/, rewrite it
    if ($app_prefix != "" && $redirect_uri ~ "^/api/v1\.0/callback/") {
        set $redirect_uri "/api/v1.0/$app_prefix/callback/";
        # Reconstruct query string with new redirect_uri
        set $args $args&redirect_uri=$redirect_uri;
    }
    
    proxy_pass http://keycloak.railway.internal:8080/;
}
```

**Note**: This is still complex because Nginx's `if` is limited and query string manipulation is tricky.

## Simplest Solution: Backend Environment Variable

While gateway rewriting is possible, it's complex and error-prone. The simplest solution is:

1. Add `OIDC_CALLBACK_PREFIX` environment variable to each backend
2. Modify the OIDC view to prepend this prefix when constructing redirect URIs
3. This is a small, maintainable change

## Recommendation

**Gateway rewriting is technically possible** but adds complexity:
- Complex query string manipulation
- Need to detect which backend sent the request
- Edge cases with URL encoding
- Harder to debug

**Backend environment variable is simpler**:
- One environment variable per backend
- Small code change to prepend prefix
- Clear and maintainable
- Easier to debug

However, if you want to avoid backend changes, gateway rewriting with Lua script or careful Nginx configuration can work.

