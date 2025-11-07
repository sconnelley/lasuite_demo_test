# Drive Backend Service

Django backend for the Drive application.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Drive repository** during the build process using build arguments.

**No manual configuration needed** - the build context stays as `deploy_test/drive-backend/`.

The Dockerfile accepts these build args (already configured in `railway.json`):
- `DRIVE_REPO_URL`: Repository URL to clone
- `DRIVE_REPO_BRANCH`: Branch to checkout (default: main)

### Environment Variables

See `.env.example` (blocked by gitignore but documented in `../drive/README.md`).

Key variables:
- `DJANGO_CONFIGURATION=Production`
- `DJANGO_SECRET_KEY=<secure-key>`
- `DATABASE_URL=postgresql://user:pass@postgres.railway.internal:5432/drive`
- `REDIS_URL=redis://redis.railway.internal:6379/0`
- `CELERY_BROKER_URL=redis://redis.railway.internal:6379/0`
- `AWS_S3_*` (S3 storage configuration)
- `OIDC_*` (Keycloak configuration)

### Startup Process

The Dockerfile CMD runs migrations automatically on startup:
1. Database migrations (`python manage.py migrate --noinput`)
2. Static file collection (`python manage.py collectstatic --noinput`)
3. Gunicorn server

### Running Migrations Manually

If migrations need to be run manually (e.g., after deploying new code with schema changes):

**Using Railway SSH**:
```bash
railway ssh -s drive-backend
python manage.py migrate --noinput
exit
```

**Using Railway Dashboard**:
1. Go to the `drive-backend` service
2. Open the service shell/terminal
3. Run: `python manage.py migrate --noinput`

### Troubleshooting

**Build fails with "not found" errors**:
- Verify build context is set to Drive repository root
- Check that Drive repository is accessible in Railway

**Backend won't start**:
- Check `DATABASE_URL` is correct
- Verify `drive` database exists
- Check Redis is running and accessible

**Migrations not applied / "relation does not exist" errors**:
- Check startup logs to see if migrations ran successfully
- Run migrations manually using `railway ssh -s drive-backend` (see above)
- Verify the `drive` database exists and `DATABASE_URL` is correct

### Configuring S3 CORS

If you get CORS errors when uploading files (403 on OPTIONS requests to S3), configure CORS on your S3 bucket:

**First, verify S3 connection and bucket**:
```bash
railway ssh -s drive-backend
python manage.py shell
```

Then in the Django shell:
```python
from django.core.files.storage import default_storage
import boto3

# Check configured bucket name
print(f"Bucket name: {default_storage.bucket_name}")

# Check S3 connection
try:
    s3_client = default_storage.connection.meta.client
    # List buckets to verify credentials
    buckets = s3_client.list_buckets()
    print("Available buckets:")
    for bucket in buckets['Buckets']:
        print(f"  - {bucket['Name']}")
    
    # Check if our bucket exists
    bucket_name = default_storage.bucket_name
    bucket_exists = any(b['Name'] == bucket_name for b in buckets['Buckets'])
    if not bucket_exists:
        print(f"\nERROR: Bucket '{bucket_name}' does not exist!")
        print(f"Create it first, then run: python manage.py bucket_cors --set")
    else:
        print(f"\nBucket '{bucket_name}' exists. You can configure CORS.")
except Exception as e:
    print(f"Error connecting to S3: {e}")
    print("Check your AWS_S3_* environment variables:")
    print(f"  AWS_S3_ENDPOINT_URL: {settings.AWS_S3_ENDPOINT_URL}")
    print(f"  AWS_S3_REGION_NAME: {settings.AWS_S3_REGION_NAME}")
    print(f"  AWS_STORAGE_BUCKET_NAME: {settings.AWS_STORAGE_BUCKET_NAME}")

exit()
```

**If bucket doesn't exist**, create it first (via AWS console or CLI), then configure CORS.

**If you get `AccessDenied` error** (IAM user lacks CORS permissions), you have two options:

**Option 1: Add IAM permissions** (recommended):
Add these permissions to your IAM user policy:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetBucketCORS",
        "s3:PutBucketCORS"
      ],
      "Resource": "arn:aws:s3:::lasuite-demo-drive-media"
    }
  ]
}
```

**Option 2: Configure CORS manually** (if you can't modify IAM):
Configure CORS directly in AWS Console or CLI:
1. Go to AWS S3 Console → `lasuite-demo-drive-media` → Permissions → CORS
2. Add this CORS configuration:
```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "HEAD", "POST", "PUT", "DELETE"],
    "AllowedOrigins": ["https://gateway-production-0504.up.railway.app"],
    "ExposeHeaders": ["Etag"],
    "MaxAgeSeconds": 3000
  }
]
```

Or via AWS CLI:
```bash
aws s3api put-bucket-cors \
  --bucket lasuite-demo-drive-media \
  --cors-configuration file://cors.json
```

Then try configuring CORS via Django command:
```bash
railway ssh -s drive-backend
python manage.py bucket_cors --set
exit
```

This command reads `DJANGO_ALLOWED_HOSTS` and automatically configures CORS rules to allow requests from your gateway domain (e.g., `https://gateway-production-0504.up.railway.app`).

**To view current CORS configuration**:
```bash
railway ssh -s drive-backend
python manage.py bucket_cors
exit
```

