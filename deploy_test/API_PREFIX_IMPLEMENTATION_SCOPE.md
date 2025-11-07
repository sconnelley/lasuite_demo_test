# API Prefix Implementation Scope Analysis

## Proposed Change

Add `API_PREFIX` environment variable to change API path structure:

**Current**: `/api/v1.0/...`
**With API_PREFIX=drive**: `/api/drive/v1.0/...`
**With API_PREFIX=docs**: `/api/docs/v1.0/...`

## Impact Assessment

### 1. Backend Settings (Easy - 5 minutes per app)

**Files to modify**:
- `drive/src/backend/drive/settings.py`
- `docs/src/backend/impress/settings.py`

**Changes**:
```python
API_PREFIX = values.Value("", environ_name="API_PREFIX", environ_prefix=None)
```

**Impact**: ✅ Low - Just add setting

---

### 2. Backend URL Patterns (Moderate - 30 minutes per app)

**Files to modify**:
- `drive/src/backend/core/urls.py` - Main API routes
- `drive/src/backend/wopi/urls.py` - WOPI routes
- `drive/src/backend/e2e/urls.py` - E2E routes
- `docs/src/backend/core/urls.py` - Main API routes

**Current pattern**:
```python
path(f"api/{settings.API_VERSION}/", include([...]))
```

**New pattern**:
```python
api_prefix = getattr(settings, "API_PREFIX", "")
if api_prefix:
    api_base = f"api/{api_prefix}/{settings.API_VERSION}/"
else:
    api_base = f"api/{settings.API_VERSION}/"

path(api_base, include([...]))
```

**Impact**: ⚠️ Moderate - Need to update all URL includes
**Files affected**: ~4-5 files per app

---

### 3. Swagger/Documentation (Easy - 10 minutes per app)

**Files to modify**:
- `drive/src/backend/drive/urls.py` - Swagger paths
- `docs/src/backend/impress/urls.py` - Swagger paths

**Current**:
```python
path(f"api/{settings.API_VERSION}/swagger.json", ...)
```

**New**:
```python
api_prefix = getattr(settings, "API_PREFIX", "")
swagger_base = f"api/{api_prefix}/{settings.API_VERSION}/" if api_prefix else f"api/{settings.API_VERSION}/"
path(f"{swagger_base}swagger.json", ...)
```

**Impact**: ✅ Low - Similar pattern to URL routes

---

### 4. OIDC Callback URLs (Easy - Already Done!)

**Current implementation**:
- We already have `OIDC_CALLBACK_PREFIX` which adds prefix to callback URLs
- With `API_PREFIX`, we could use it instead!

**Modification needed**:
```python
# Instead of OIDC_CALLBACK_PREFIX, use API_PREFIX
api_prefix = getattr(settings, "API_PREFIX", "")
if api_prefix:
    redirect_uri = f"/api/{api_prefix}/{settings.API_VERSION}/callback/"
else:
    redirect_uri = f"/api/{settings.API_VERSION}/callback/"
```

**Impact**: ✅ Low - Could simplify our OIDC implementation

---

### 5. Frontend API Client (Easy - 10 minutes per app)

**Files to modify**:
- `drive/src/frontend/apps/drive/src/features/api/utils.ts`
- `docs/src/frontend/apps/impress/src/api/config.ts`

**Current**:
```typescript
const baseApiUrl = () => "/api/v1.0/";
```

**New**:
```typescript
const API_PREFIX = process.env.NEXT_PUBLIC_API_PREFIX || "";
const baseApiUrl = () => API_PREFIX ? `/api/${API_PREFIX}/v1.0/` : "/api/v1.0/";
```

**Impact**: ✅ Low - Simple change

---

### 6. Tests (High - 2-4 hours per app)

**Files affected**: Many test files with hardcoded paths

**Example**:
```python
# Current
response = client.get("/api/v1.0/users/")

# New
api_prefix = getattr(settings, "API_PREFIX", "")
api_base = f"/api/{api_prefix}/v1.0/" if api_prefix else "/api/v1.0/"
response = client.get(f"{api_base}users/")
```

**Options**:

**Option A: Helper Function** (Recommended)
```python
# In test base class or utility
def api_url(path):
    """Construct API URL with prefix if configured."""
    api_prefix = getattr(settings, "API_PREFIX", "")
    if api_prefix:
        return f"/api/{api_prefix}/v1.0{path}"
    return f"/api/v1.0{path}"

# Usage
response = client.get(api_url("/users/"))
```

**Option B: Update All Tests**
- Search and replace all `/api/v1.0/` with variable
- More work but more explicit

**Impact**: ⚠️⚠️ High - Many test files need updates
**Estimated**: ~50-100 test files per app with hardcoded paths

---

### 7. Gateway Routing (Moderate - 30 minutes)

**Files to modify**:
- `deploy_test/gateway/nginx.conf`

**Current routing**:
```nginx
location /api/v1.0/ {
    proxy_pass http://drive-backend.railway.internal:8000;
}
```

**New routing**:
```nginx
# Drive API
location /api/drive/v1.0/ {
    rewrite ^/api/drive/v1\.0/(.*)$ /api/v1.0/$1 break;
    proxy_pass http://drive-backend.railway.internal:8000;
}

# Docs API
location /api/docs/v1.0/ {
    rewrite ^/api/docs/v1\.0/(.*)$ /api/v1.0/$1 break;
    proxy_pass http://docs-backend.railway.internal:8000;
}
```

**Impact**: ⚠️ Moderate - Need to update routing rules

---

### 8. Documentation (Low - 30 minutes)

**Files to update**:
- API documentation
- README files
- Migration guides

**Impact**: ✅ Low - Mostly documentation updates

---

## Summary

### Work Estimate

| Component | Drive | Docs | Total |
|-----------|-------|------|-------|
| Backend Settings | 5 min | 5 min | 10 min |
| Backend URLs | 30 min | 30 min | 60 min |
| Swagger | 10 min | 10 min | 20 min |
| OIDC (simplify) | 10 min | 10 min | 20 min |
| Frontend | 10 min | 10 min | 20 min |
| Tests | 2-4 hrs | 2-4 hrs | 4-8 hrs |
| Gateway | 30 min | - | 30 min |
| Documentation | 30 min | - | 30 min |
| **TOTAL** | **3.5-5.5 hrs** | **2.5-4.5 hrs** | **6-10 hrs** |

### Complexity Breakdown

**Easy (Low Risk)**:
- ✅ Backend settings
- ✅ Frontend API client
- ✅ Swagger paths
- ✅ Gateway routing

**Moderate (Medium Risk)**:
- ⚠️ Backend URL patterns
- ⚠️ Gateway routing (if using complex patterns)

**High (High Risk)**:
- ⚠️⚠️ Tests (many files, risk of missing some)

---

## Benefits of This Approach

1. **Cleaner Architecture**: API prefix is part of the URL structure
2. **Simplifies OIDC**: Can use `API_PREFIX` instead of `OIDC_CALLBACK_PREFIX`
3. **Better Separation**: Each app has its own API namespace
4. **Gateway Routing**: Simple path-based routing (no prefix detection needed)

## Risks

1. **Breaking Changes**: If tests are not updated, CI/CD will fail
2. **Missing Updates**: Some hardcoded paths might be missed
3. **Backward Compatibility**: Need to handle empty `API_PREFIX` for backward compatibility

## Recommendation

**This is a good architectural change** but requires:
- ✅ Careful testing
- ✅ Comprehensive test updates
- ✅ Backward compatibility (empty prefix = current behavior)

**Estimated Total Time**: 6-10 hours of focused work

**Alternative**: If we just want to fix OIDC routing, our current `OIDC_CALLBACK_PREFIX` approach is simpler (already done, ~1 hour total).

