# Use official Keycloak image directly
# No need to build if we're not adding custom providers
FROM quay.io/keycloak/keycloak:latest

# Copy Java crypto policy config (if needed)
COPY java.config /etc/crypto-policies/back-ends/java.config

# Note: If you need to add custom providers later, uncomment below:
# ADD --chown=keycloak:keycloak https://github.com/klausbetz/apple-identity-provider-keycloak/releases/download/1.7.1/apple-identity-provider-1.7.1.jar /opt/keycloak/providers/
# Then you would need to build, but Railway may need more memory (upgrade plan)

ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]

EXPOSE 8080

# Start Keycloak in development mode
# --health-enabled=true: Enables health endpoints on main HTTP port
# --http-port=8080: Explicitly set HTTP port
# --import-realm: Import realm configuration if present
# Note: In start-dev mode, Keycloak automatically updates database schema
# If you get Liquibase checksum errors, drop and recreate the keycloak database
CMD ["start-dev", "--health-enabled=true", "--http-port=8080"]

# Use the official Keycloak image as the base
# FROM quay.io/keycloak/keycloak:latest

# If you have custom providers or extensions, add them here
# For example, to add a custom JAR file:
# COPY my-custom-provider.jar /opt/keycloak/providers/

# Build and optimize the Keycloak server for production
# This step is crucial for efficient deployments
# RUN /opt/keycloak/bin/kc.sh build

# Expose the default Keycloak HTTP port
# EXPOSE 8080

# Define the command to start Keycloak
# ENTRYPOINT ["/opt/keycloak/bin/kc.sh", "start", "--optimized"]

# Set working directory
# USER root

# Railway uses PORT environment variable, Keycloak needs to listen on it
# We'll configure this via start-dev command arguments

# Copy any custom configuration files if needed
# COPY realm-export.json /opt/keycloak/data/import/realm-export.json

# Switch back to keycloak user (required by Keycloak image)
#USER keycloak

# Expose default Keycloak port
# EXPOSE 3001

# Start Keycloak in development mode with Railway-specific configuration
# --health-enabled=true exposes health endpoints on main HTTP port (8080)
#CMD ["start-dev", "--health-enabled=true"]

