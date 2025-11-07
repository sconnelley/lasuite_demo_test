# Drive Worker Service

Celery worker for Drive background task processing.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Drive repository** during the build process.

**No manual configuration needed** - the build context stays as `deploy_test/drive-worker/`.

### Environment Variables

Same as `drive-backend`, excluding OIDC/web-specific ones:

- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<same-as-backend>`
- `DATABASE_URL=postgresql://user:pass@postgres.railway.internal:5432/drive`
- `REDIS_URL=redis://redis.railway.internal:6379/0`
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/0`
- `AWS_S3_*` (same as backend)
- `DJANGO_CELERY_CONCURRENCY` (optional, defaults to 2)

### Notes

- Worker runs Celery with beat scheduler
- No exposed ports
- Processes background tasks and scheduled jobs
- Monitor via Railway logs

