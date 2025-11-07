#!/bin/sh
set -e

echo "Starting Drive worker..."

# Run migrations (beat scheduler needs database tables)
echo "Running database migrations..."
python manage.py migrate --noinput

# Start Celery worker with beat scheduler
echo "Starting Celery worker with beat scheduler..."
exec celery -A drive.celery_app worker --task-events --beat -l INFO -c ${DJANGO_CELERY_CONCURRENCY:-2} -Q celery,default

