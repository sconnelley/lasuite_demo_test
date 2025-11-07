# Migration Plan: Separate OIDC Clients for Drive and Docs

This guide migrates from a shared OIDC client (`lasuite`) to separate clients (`drive` and `docs`) to simplify Nginx routing and improve maintainability.

## Overview

**Current Setup:**
- Single shared client: `lasuite`
- Complex Nginx routing based on referer/cookies for 6+ endpoints
- All callbacks go to `/api/v1.0/callback/*`

**New Setup:**
- Separate clients: `drive` and `docs`
- Simple Nginx routing based on URL paths
- Drive callbacks: `/api/v1.0/drive/callback/*`
- Docs callbacks: `/api/v1.0/docs/callback/*`

## Benefits

1. **Simpler Nginx Configuration**: No more referer/cookie-based routing
2. **Clearer Separation**: Each app has its own OIDC client
3. **Easier Debugging**: Path-based routing is more predictable
4. **SSO Still Works**: Users authenticate once via Keycloak session

## Prerequisites

- Access to Keycloak admin console
- Ability to update environment variables in Railway
- Ability to redeploy services

## Step 1: Create Separate Keycloak Clients

### 1a. Create Drive Client

1. Access Keycloak admin: `https://gateway-production-0504.up.railway.app/auth/admin`
2. Select the `lasuite` realm (or create it if it doesn't exist)
3. Go to "Clients" → "Create client"
4. **Client ID**: `drive`
5. **Client authentication**: ON
6. **Standard flow**: ON
7. **Login Settings**:
   - **Root URL**: `https://gateway-production-0504.up.railway.app`
   - **Admin URL**: `https://gateway-production-0504.up.railway.app`
   - **Valid redirect URIs**: 
     ```
     https://gateway-production-0504.up.railway.app/api/v1.0/drive/callback/*
     ```
   - **Valid post logout redirect URIs**:
     ```
     https://gateway-production-0504.up.railway.app/
     https://gateway-production-0504.up.railway.app/api/v1.0/drive/logout-callback/*
     ```
   - **Web origins**: `https://gateway-production-0504.up.railway.app`
8. Go to "Credentials" tab and copy the client secret (save this for Step 2)

### 1b. Create Docs Client

1. In the same realm, go to "Clients" → "Create client"
2. **Client ID**: `docs`
3. **Client authentication**: ON
4. **Standard flow**: ON
5. **Login Settings**:
   - **Root URL**: `https://gateway-production-0504.up.railway.app`
   - **Admin URL**: `https://gateway-production-0504.up.railway.app`
   - **Valid redirect URIs**: 
     ```
     https://gateway-production-0504.up.railway.app/api/v1.0/docs/callback/*
     ```
   - **Valid post logout redirect URIs**:
     ```
     https://gateway-production-0504.up.railway.app/
     https://gateway-production-0504.up.railway.app/api/v1.0/docs/logout-callback/*
     ```
   - **Web origins**: `https://gateway-production-0504.up.railway.app`
6. Go to "Credentials" tab and copy the client secret (save this for Step 2)

### 1c. (Optional) Remove or Disable Shared Client

If you want to clean up, you can disable or delete the `lasuite` client after migration is complete and verified.

## Step 2: Update Backend Environment Variables

### 2a. Update Drive Backend

In Railway dashboard → `drive-backend` service → "Variables" tab, update:

- `OIDC_RP_CLIENT_ID=drive` (was `lasuite`)
- `OIDC_RP_CLIENT_SECRET=<drive-client-secret-from-step-1a>` (new secret from Drive client)
- `OIDC_CALLBACK_PREFIX=drive` (NEW - tells backend to prepend `/drive/` to callback URLs)
- `OIDC_OP_JWKS_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/certs` (unchanged)
- `OIDC_OP_AUTHORIZATION_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/auth` (unchanged)
- `OIDC_OP_TOKEN_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/token` (unchanged)
- `OIDC_OP_USER_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/userinfo` (unchanged)
- `OIDC_OP_LOGOUT_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/logout` (unchanged)
- `LOGIN_REDIRECT_URL=https://gateway-production-0504.up.railway.app/drive/` (unchanged)
- `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (unchanged)

**Note**: The OIDC endpoints remain the same (same realm), only the client ID and secret change.

### 2b. Update Docs Backend

In Railway dashboard → `docs-backend` service → "Variables" tab, update:

- `OIDC_RP_CLIENT_ID=docs` (was `lasuite`)
- `OIDC_RP_CLIENT_SECRET=<docs-client-secret-from-step-1b>` (new secret from Docs client)
- `OIDC_CALLBACK_PREFIX=docs` (NEW - tells backend to prepend `/docs/` to callback URLs)
- `OIDC_OP_JWKS_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/certs` (unchanged)
- `OIDC_OP_AUTHORIZATION_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/auth` (unchanged)
- `OIDC_OP_TOKEN_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/token` (unchanged)
- `OIDC_OP_USER_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/userinfo` (unchanged)
- `OIDC_OP_LOGOUT_ENDPOINT=https://gateway-production-0504.up.railway.app/auth/realms/lasuite/protocol/openid-connect/logout` (unchanged)
- `LOGIN_REDIRECT_URL=https://gateway-production-0504.up.railway.app/docs/` (unchanged)
- `LOGOUT_REDIRECT_URL=https://gateway-production-0504.up.railway.app/` (unchanged)

## Step 3: Backend Code Changes (✅ IMPLEMENTED)

**✅ Implementation Complete**: The backend code has been updated to support `OIDC_CALLBACK_PREFIX`.

### What Was Changed

1. **Settings Added**:
   - `OIDC_CALLBACK_PREFIX` setting added to both Drive and Docs backends
   - Defaults to empty string (backward compatible)

2. **Custom Views Created**:
   - `OIDCAuthenticationRequestView`: Prepends prefix to `redirect_uri` when constructing authorization URL
   - `OIDCLogoutView`: Prepends prefix to `post_logout_redirect_uri` when constructing logout URL

3. **URL Configuration Updated**:
   - Both Drive and Docs URL configs now filter OIDC URLs and replace authenticate/logout views with custom ones

### Files Modified

**Drive**:
- `drive/src/backend/drive/settings.py`: Added `OIDC_CALLBACK_PREFIX` setting
- `drive/src/backend/core/authentication/views.py`: Added custom authenticate and logout views
- `drive/src/backend/core/urls.py`: Updated to use custom views

**Docs**:
- `docs/src/backend/impress/settings.py`: Added `OIDC_CALLBACK_PREFIX` setting
- `docs/src/backend/core/authentication/views.py`: Created with custom authenticate and logout views
- `docs/src/backend/core/urls.py`: Updated to use custom views

### How It Works

1. When user clicks login → Backend's `OIDCAuthenticationRequestView.get()` is called
2. Parent method constructs authorization URL with `redirect_uri=/api/v1.0/callback/`
3. Our override prepends the prefix: `redirect_uri=/api/v1.0/drive/callback/` (or `/docs/`)
4. User is redirected to Keycloak with the prefixed callback URL
5. Keycloak redirects back to the prefixed callback URL
6. Gateway routes based on path prefix (no referer/cookie needed!)

Same flow for logout callback URLs.

## Step 4: Update Nginx Configuration

Update `deploy_test/gateway/nginx.conf` to use simple path-based routing.

### Key Changes

1. **Remove Complex Maps**: No more referer/cookie-based routing maps
2. **Add Path-Based Routes**: Route `/api/v1.0/drive/*` to `drive-backend` and `/api/v1.0/docs/*` to `docs-backend`
3. **Strip Prefix**: When proxying, strip the `/drive/` or `/docs/` prefix so backend receives `/api/v1.0/...`

### Implementation

See `gateway/nginx-simplified-separate-clients.conf.example` for a complete example.

**Key Pattern**:
```nginx
# Drive API routes
location /api/v1.0/drive/ {
    # Strip /drive/ prefix when proxying
    rewrite ^/api/v1\.0/drive/(.*)$ /api/v1.0/$1 break;
    proxy_pass http://drive-backend.railway.internal:8000;
    # ... standard proxy headers ...
}

# Docs API routes  
location /api/v1.0/docs/ {
    # Strip /docs/ prefix when proxying
    rewrite ^/api/v1\.0/docs/(.*)$ /api/v1.0/$1 break;
    proxy_pass http://docs-backend.railway.internal:8000;
    # ... standard proxy headers ...
}
```

**Note**: The gateway strips the prefix so backends receive standard paths like `/api/v1.0/callback/`, but the callback URLs sent to Keycloak include the prefix (e.g., `/api/v1.0/drive/callback/`).

## Step 5: Update Frontend API Configuration

**⚠️ IMPORTANT**: Frontends need to use prefixed API paths so the gateway can route correctly.

### 5a. Update Drive Frontend

Update `baseApiUrl()` to include `/drive/` prefix:
- **File**: `drive/src/frontend/apps/drive/src/api/config.ts` (or similar)
- **Change**: `/api/v1.0/` → `/api/v1.0/drive/`

Or set environment variable:
- `NEXT_PUBLIC_API_BASE_PATH=/api/v1.0/drive`

### 5b. Update Docs Frontend

Update `baseApiUrl()` to include `/docs/` prefix:
- **File**: `docs/src/frontend/apps/impress/src/api/config.ts` (or similar)
- **Change**: `/api/v1.0/` → `/api/v1.0/docs/`

Or set environment variable:
- `NEXT_PUBLIC_API_BASE_PATH=/api/v1.0/docs`

**Why**: The gateway routes based on path prefix. Frontend calls `/api/v1.0/drive/authenticate/`, gateway routes to `drive-backend` and strips prefix, backend receives `/api/v1.0/authenticate/`.

## Step 7: Testing

1. **Test Drive Login**:
   - Visit `/drive/`
   - Click login
   - Should redirect to Keycloak
   - After authentication, should redirect to `/drive/`
   - Should be logged in

2. **Test Docs Login**:
   - Visit `/docs/`
   - Click login
   - Should redirect to Keycloak
   - After authentication, should redirect to `/docs/`
   - Should be logged in

3. **Test SSO**:
   - Login to Drive
   - Visit `/docs/`
   - Should be automatically logged in (Keycloak session)

4. **Test Drive Logout**:
   - Logout from Drive
   - Should redirect to root `/`

5. **Test Docs Logout**:
   - Logout from Docs
   - Should redirect to root `/`

## Rollback Plan

If issues occur:

1. Revert Nginx configuration to previous version
2. Revert backend environment variables to use `lasuite` client
3. Re-enable `lasuite` client in Keycloak (if disabled)

## Notes

- SSO still works because both clients are in the same Keycloak realm
- Users authenticate once and can access both apps
- The migration is reversible if needed
- Consider updating documentation after successful migration

