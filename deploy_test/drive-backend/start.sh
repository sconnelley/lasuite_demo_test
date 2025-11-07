#!/bin/sh
set -e

echo "Starting Drive backend..."

# Run migrations
echo "Running database migrations..."
python manage.py migrate --noinput

# Collect static files
echo "Collecting static files..."
python manage.py collectstatic --noinput

# Start gunicorn
echo "Starting Gunicorn server..."
exec gunicorn -c /usr/local/etc/gunicorn/drive.py drive.wsgi:application

