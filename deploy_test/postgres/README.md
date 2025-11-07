# PostgreSQL Service

This directory represents a PostgreSQL database service for Railway.

## Important Note

**Railway provides managed PostgreSQL databases.** Instead of deploying PostgreSQL from this directory, you should:

1. **Use Railway's Database Service** (Recommended):
   - In Railway dashboard, click "New" → "Database" → "Add PostgreSQL"
   - Railway will provision and manage the database for you
   - Automatic backups, scaling, and monitoring included
   - Connection string provided as `DATABASE_URL` environment variable

2. **Or use this placeholder** for multi-service deployment structure

## If Using Railway's Managed Database

Simply delete this directory and provision PostgreSQL through Railway's dashboard. The `DATABASE_URL` will be automatically available to your other services.

## Environment Variables

When using Railway's managed PostgreSQL, you'll get:

- `DATABASE_URL` - Full connection string
- `PGHOST` - Database host
- `PGPORT` - Database port (default: 5432)
- `PGUSER` - Database user
- `PGPASSWORD` - Database password
- `PGDATABASE` - Database name

These are automatically injected into services that reference the database.

## Connection from Frontend

The frontend service can connect using the `DATABASE_URL` environment variable:

```javascript
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});
```

## Creating Additional Databases

Railway's managed PostgreSQL service creates a default database, but you can create additional databases as needed.

### Creating the `drive` Database

For the Drive application, you need to create a `drive` database. You have several options:

**Option 1: Railway SSH (Recommended)**

```bash
# SSH into the Postgres service
railway ssh -s Postgres

# Then run:
psql -c "CREATE DATABASE drive;"

# Exit when done
exit
```

**Option 2: Railway CLI Connect**

```bash
# Connect to PostgreSQL using Railway CLI
railway connect postgres

# Then run:
CREATE DATABASE drive;
```

**Option 3: Railway Dashboard**

1. Go to your PostgreSQL service in Railway dashboard
2. Click "Connect" tab
3. Use the provided connection string with a PostgreSQL client
4. Connect and run: `CREATE DATABASE drive;`

**Option 4: From Another Service**

If you have a service with PostgreSQL client installed:

```bash
# SSH into backend service to use dbshell:
railway ssh -s drive-backend
python manage.py dbshell

# Or use psql directly via SSH into Postgres:
railway ssh -s Postgres
psql -c "CREATE DATABASE drive;"
exit
```

### Creating the `keycloak` Database

Similarly for Keycloak:

```bash
CREATE DATABASE keycloak;
```

### Creating the `impress` Database

For the Docs application, you need to create an `impress` database. You have several options:

**Option 1: Railway SSH (Recommended)**

```bash
# SSH into the Postgres service
railway ssh -s Postgres

# Then run:
psql -c "CREATE DATABASE impress;"

# Exit when done
exit
```

**Option 2: Railway CLI Connect**

```bash
# Connect to PostgreSQL using Railway CLI
railway connect postgres

# Then run:
CREATE DATABASE impress;
```

**Option 3: Railway Dashboard**

1. Go to your PostgreSQL service in Railway dashboard
2. Click "Connect" tab
3. Use the provided connection string with a PostgreSQL client
4. Connect and run: `CREATE DATABASE impress;`

**Option 4: From Another Service**

If you have a service with PostgreSQL client installed:

```bash
# From a backend service:
railway ssh -s docs-backend
python manage.py dbshell

# Or use psql directly via SSH into Postgres:
railway ssh -s Postgres
psql -c "CREATE DATABASE impress;"
exit
```

### Local Testing

For local testing with Docker Compose, the `docker-compose.yml` uses `POSTGRES_MULTIPLE_DATABASES` environment variable to automatically create multiple databases:

```yaml
postgres:
  environment:
    POSTGRES_MULTIPLE_DATABASES: keycloak,drive,impress
```

This requires a custom entrypoint script that creates multiple databases on startup.

## For Testing Locally

Use Docker Compose to run PostgreSQL locally:

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: testuser
      POSTGRES_PASSWORD: testpass
      POSTGRES_DB: testdb
      POSTGRES_MULTIPLE_DATABASES: keycloak,drive
    ports:
      - "5432:5432"
```

