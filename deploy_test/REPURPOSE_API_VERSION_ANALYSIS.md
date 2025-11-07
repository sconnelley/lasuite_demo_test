# Repurposing API_VERSION Analysis

## Current Usage

### 1. URL Patterns (Multiple files)
```python
# Current
path(f"api/{settings.API_VERSION}/", include([...]))
# Results in: /api/v1.0/

# If we change API_VERSION to "drive/v1.0"
path(f"api/{settings.API_VERSION}/", include([...]))
# Results in: /api/drive/v1.0/ ✅ PERFECT!
```

### 2. Swagger Documentation
```python
# Current
SpectacularJSONAPIView.as_view(
    api_version=settings.API_VERSION,  # "v1.0"
    ...
)

# If we change API_VERSION to "drive/v1.0"
# Need to extract just the version part
api_version_param = settings.API_VERSION.split('/')[-1]  # "v1.0"
SpectacularJSONAPIView.as_view(
    api_version=api_version_param,
    ...
)
```

### 3. Shell Scripts
```bash
# Current (hardcoded)
python manage.py spectacular --api-version 'v1.0' ...

# Could be updated to use environment variable
python manage.py spectacular --api-version "${API_VERSION##*/}" ...
```

## Implementation Approach

### Option A: Simple Repurpose (Change Value)

**For Drive**:
```python
API_VERSION = "drive/v1.0"
```

**For Docs**:
```python
API_VERSION = "docs/v1.0"
```

**Pros**:
- ✅ Minimal code changes - URL patterns work automatically
- ✅ No new variable needed
- ✅ Backward compatible if empty/None checks added

**Cons**:
- ⚠️ Need to extract version for Swagger
- ⚠️ Semantic confusion (is "drive" part of the version?)
- ⚠️ Breaking change if API_VERSION used elsewhere expecting just version

### Option B: Parse and Extract (Recommended)

**Settings**:
```python
# Full API path
API_VERSION = "drive/v1.0"  # or "docs/v1.0"

# Helper property to extract just version
@property
def API_VERSION_NUMBER(self):
    """Extract just the version part (e.g., 'v1.0' from 'drive/v1.0')."""
    return self.API_VERSION.split('/')[-1] if '/' in self.API_VERSION else self.API_VERSION
```

**Usage in URLs**:
```python
# URLs use full path
path(f"api/{settings.API_VERSION}/", include([...]))  # /api/drive/v1.0/
```

**Usage in Swagger**:
```python
# Swagger uses just version
SpectacularJSONAPIView.as_view(
    api_version=settings.API_VERSION_NUMBER,  # "v1.0"
    ...
)
```

## Work Estimate

### Minimal Changes (Option A)

| Component | Files | Time | Notes |
|-----------|-------|------|-------|
| Settings | 2 | 2 min | Change `API_VERSION` value |
| Swagger | 2 | 10 min | Extract version part |
| Shell scripts | 2 | 5 min | Update to use env var or extract |
| Frontend | 2 | 10 min | Parse `API_VERSION` from env |
| Gateway | 1 | 15 min | Update routing |
| Tests | ~50-100 | 2-4 hrs | Update hardcoded paths |
| **TOTAL** | | **2.5-4.5 hrs** | Much less than new variable! |

### Benefits

1. ✅ **Minimal Code Changes**: URL patterns work automatically
2. ✅ **No New Variable**: Reuses existing `API_VERSION`
3. ✅ **Backward Compatible**: Can handle both formats
4. ✅ **Simpler**: Less code to maintain

### Implementation Example

**Drive Settings**:
```python
# In drive/src/backend/drive/settings.py
API_VERSION = values.Value(
    "v1.0",  # Default (backward compatible)
    environ_name="API_VERSION", 
    environ_prefix=None
)

# Helper property
@property
def API_VERSION_NUMBER(self):
    """Extract version number from API_VERSION (handles 'drive/v1.0' or 'v1.0')."""
    version = self.API_VERSION
    return version.split('/')[-1] if '/' in version else version
```

**URL Patterns** (No changes needed!):
```python
# This already works!
path(f"api/{settings.API_VERSION}/", include([...]))
```

**Swagger** (Extract version):
```python
# Extract just version for Swagger
api_version = settings.API_VERSION_NUMBER if hasattr(settings, 'API_VERSION_NUMBER') else settings.API_VERSION.split('/')[-1]

SpectacularJSONAPIView.as_view(
    api_version=api_version,
    ...
)
```

**Frontend**:
```typescript
// Parse API_VERSION from env
const API_VERSION = process.env.NEXT_PUBLIC_API_VERSION || "v1.0";
// If "drive/v1.0", extract "v1.0" for baseApiUrl, but use full path for routing
const apiVersionNumber = API_VERSION.split('/').pop() || "1.0";
const baseApiUrl = () => `${backendUrl()}/api/${API_VERSION}/`;
```

## Comparison: New Variable vs Repurpose

| Aspect | New `API_PREFIX` | Repurpose `API_VERSION` |
|--------|------------------|------------------------|
| Code Changes | More (new variable everywhere) | Less (mostly URL patterns already work) |
| Settings | 2 variables | 1 variable |
| URL Patterns | Need to construct path | Automatic |
| Swagger | Need to construct path | Extract version |
| Frontend | Need to construct path | Parse from env |
| Tests | Update all paths | Update all paths (same) |
| **Total Time** | **6-10 hrs** | **2.5-4.5 hrs** |

## Recommendation

**Repurposing `API_VERSION` is the better approach!**

- ✅ Less code changes
- ✅ URL patterns work automatically
- ✅ No new variable to maintain
- ✅ Backward compatible (can handle both formats)

**Implementation Steps**:
1. Change `API_VERSION` default or add environment variable support
2. Add helper to extract version number for Swagger
3. Update Swagger views to use extracted version
4. Update frontend to parse `API_VERSION` from env
5. Update gateway routing
6. Update tests (same work either way)

**Estimated Time**: 2.5-4.5 hours (vs 6-10 hours for new variable)

