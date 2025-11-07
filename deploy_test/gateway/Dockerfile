FROM nginx

# Copy nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

# Copy startup script
COPY start.sh /start.sh
RUN chmod +x /start.sh

# Expose ports (Railway will override with PORT env var)
EXPOSE 80

# Health check (Railway will use healthcheckPath from railway.json)
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost:${PORT:-80}/health || exit 1

CMD ["/start.sh"]

