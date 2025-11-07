# Drive Frontend Service

Next.js static export for the Drive application, served by Nginx.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Drive repository** during the build process.

**No manual configuration needed** - the build context stays as `deploy_test/drive-frontend/`.

### Environment Variables

- `NEXT_PUBLIC_API_BASE_PATH=/api/drive`
- `NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app`

### Build Arguments

The `API_ORIGIN` build arg is set in `railway.json`. Update it if your gateway domain differs.

### Railway PORT Configuration

The `start.sh` script automatically updates the Nginx configuration to listen on Railway's dynamic `PORT` environment variable. The `default.conf` file hardcodes `listen 8080`, but this is replaced at runtime if `PORT` is set.

### Notes

- Frontend is a static Next.js export (no Node.js runtime needed)
- Nginx serves the static files (default port 8080, or Railway's `PORT` if set)
- Accessible via gateway at `/drive/`

