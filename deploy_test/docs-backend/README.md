# Docs Backend Service

Django backend for the Docs application.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Docs repository** during the build process using build arguments.

**No manual configuration needed** - the build context stays as `deploy_test/docs-backend/`.

The Dockerfile accepts these build args (already configured in `railway.json`):
- `DOCS_REPO_URL`: Repository URL to clone
- `DOCS_REPO_BRANCH`: Branch to checkout (default: main)

### Environment Variables

Key variables:
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<secure-key>` (different from Drive)
- **Database connection** (Docs uses individual `DB_*` variables, NOT `DATABASE_URL`):
  - `DB_HOST=postgres.railway.internal` (MUST be set - defaults to `localhost` if not set)
  - `DB_NAME=railway` (or `impress` if using separate database)
  - `DB_USER=postgres`
  - `DB_PASSWORD=<your-postgres-password>`
  - `DB_PORT=5432`
- `REDIS_URL=redis://redis.railway.internal:6379/1` (Note: DB 1, Drive uses DB 0)
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/1`
- `AWS_S3_*` (S3 storage configuration for Docs media)
- `OIDC_*` (Keycloak configuration, shared client ID with Drive for SSO: `lasuite`)

### Startup Process

The Dockerfile CMD runs migrations automatically on startup:
1. Database migrations (`python manage.py migrate --noinput`)
2. Static file collection (`python manage.py collectstatic --noinput`)
3. Gunicorn server

### Running Migrations Manually

If migrations need to be run manually:

**Using Railway SSH**:
```bash
railway ssh -s docs-backend
python manage.py migrate --noinput
exit
```

### Troubleshooting

**Build fails with "not found" errors**:
- Verify build context is set to Docs repository root
- Check that Docs repository is accessible in Railway

**Backend won't start - Database connection refused**:
- **Most Common**: `DB_HOST` environment variable is not set (defaults to `localhost`)
- Docs uses individual `DB_*` variables (NOT `DATABASE_URL` like Drive)
- Verify these are set in Railway dashboard:
  - `DB_HOST=postgres.railway.internal` (CRITICAL - must be set!)
  - `DB_NAME=railway` (or `impress`)
  - `DB_USER=postgres`
  - `DB_PASSWORD=<your-postgres-password>`
  - `DB_PORT=5432`
- After fixing, redeploy: `railway up --service docs-backend`

**Backend won't start - Other issues**:
- Check `DB_*` environment variables are correct
- Verify database exists (check `DB_NAME` matches actual database name)
- Check Redis is running and accessible

**Migrations not applied / "relation does not exist" errors**:
- Check startup logs to see if migrations ran successfully
- Run migrations manually using `railway ssh -s docs-backend` (see above)
- Verify the database exists and `DB_*` environment variables are correct

