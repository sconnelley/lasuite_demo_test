# Docs Worker Service

Celery worker for the Docs application, handles background tasks and scheduled jobs.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Docs repository** during the build process.

**No manual configuration needed** - the build context stays as `deploy_test/docs-worker/`.

### Environment Variables

Same as `docs-backend` (excluding OIDC/web-specific ones):
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<same-as-docs-backend>`
- **Database connection** (Docs uses individual `DB_*` variables, NOT `DATABASE_URL`):
  - `DB_HOST=postgres.railway.internal`
  - `DB_NAME=railway` (or `impress`)
  - `DB_USER=postgres`
  - `DB_PASSWORD=<your-postgres-password>`
  - `DB_PORT=5432`
- `REDIS_URL=redis://redis.railway.internal:6379/1` (or use Railway's provided Redis connection string if it includes authentication)
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/1` (must match REDIS_URL format)
- `AWS_S3_*` (same as docs-backend)

### Startup Process

The Dockerfile CMD runs migrations automatically on startup, then starts Celery:
1. Database migrations (`python manage.py migrate --noinput`)
2. Celery worker with beat scheduler (schedule file stored in `/data/celery/celerybeat-schedule`)

### Troubleshooting

**Worker won't start - Redis Authentication Error**:
- **Error**: `Cannot connect to redis://redis.railway.internal:6379/1: Authentication required.`
- **Fix**: Railway's managed Redis may require authentication. Use the Redis connection string provided in Railway's Redis service variables (includes password). Format: `redis://:password@redis.railway.internal:6379/1`
- Update both `REDIS_URL` and `CELERY_BROKER_URL` with the same authenticated connection string

**Worker won't start - Celery Beat Permission Error**:
- **Error**: `PermissionError: [Errno 13] Permission denied: 'celerybeat-schedule'`
- **Fix**: This is now handled automatically - the schedule file is stored in `/data/celery/` which is writable by the runtime user

**Worker won't start - Other issues**:
- Check `DB_*` environment variables are correct (not `DATABASE_URL`)
- Verify `impress` database exists
- Check Redis is running and accessible
- Verify migrations ran successfully

