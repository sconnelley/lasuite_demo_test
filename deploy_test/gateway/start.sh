#!/bin/sh
set -e

# Railway provides PORT environment variable
# Nginx needs to listen on this port
if [ -n "$PORT" ]; then
    echo "Railway PORT detected: $PORT"
    # Replace port 80 with Railway's PORT in nginx config
    sed -i "s/listen 80;/listen $PORT;/g" /etc/nginx/nginx.conf
    sed -i "s/listen \[::\]:80;/listen [::]:$PORT;/g" /etc/nginx/nginx.conf
fi

# Test nginx configuration
echo "Testing nginx configuration..."
nginx -t

# Start nginx
echo "Starting nginx..."
exec nginx -g "daemon off;"

