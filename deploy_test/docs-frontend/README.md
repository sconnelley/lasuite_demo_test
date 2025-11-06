# Docs Frontend Service

Next.js static export for the Docs application, served by Nginx.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Docs repository** during the build process.

**No manual configuration needed** - the build context stays as `deploy_test/docs-frontend/`.

### Environment Variables

- `NEXT_PUBLIC_API_BASE_PATH=/api/docs`
- `NEXT_PUBLIC_API_ORIGIN=https://gateway-production-0504.up.railway.app`

### Build Arguments

The build args are set in `railway.json`:
- `API_ORIGIN`: Gateway domain (update if different)
- `SW_DEACTIVATED`: Set to `true` to disable service workers
- `PUBLISH_AS_MIT`: Set to `true` to build MIT-compatible version (excludes GPL-licensed XL packages)

### Notes

- Frontend is a static Next.js export (no Node.js runtime needed)
- Nginx serves the static files (default port 8080, or Railway's `PORT` if set)
- Accessible via gateway at `/docs/`
- `basePath: "/docs"` is automatically injected into `next.config.js` during build

