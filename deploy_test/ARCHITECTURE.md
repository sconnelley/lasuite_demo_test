# Architecture Diagram

## Railway Deployment Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Railway Project                          │
│                     "la-suite-test"                             │
└─────────────────────────────────────────────────────────────────┘
                                │
                                │
                ┌───────────────┴───────────────┐
                │                               │
                │                               │
┌───────────────▼────────────────┐   ┌─────────▼──────────────┐
│   Gateway Service (Public)     │   │  PostgreSQL (Managed)  │
│   ┌─────────────────────────┐  │   │  ┌──────────────────┐  │
│   │  Nginx 1.25 Alpine      │  │   │  │  PostgreSQL 16   │  │
│   │  Port: 80               │  │   │  │  Port: 5432      │  │
│   │  Health: /health        │  │   │  │  Auto-managed    │  │
│   └─────────────────────────┘  │   │  └──────────────────┘  │
│   Public Domain:                │   │  DATABASE_URL          │
│   your-project.up.railway.app   │   │  Auto-provided         │
└────────────┬────────────────────┘   └────────────────────────┘
             │                                      │
             │ Proxy                                │
             │ http://frontend:3000                 │ Connection
             │                                      │
┌────────────▼────────────────────────────────────┐│
│   Frontend Service (Private)                    ││
│   ┌──────────────────────────────────────────┐  ││
│   │  Node.js 20 + Express                    │  ││
│   │  Port: 3000                              │  ││
│   │  Health: /health                         │  ││
│   │  API: /api/info                          │  ││
│   └──────────────────────────────────────────┘  ││
│   Endpoints:                                     ││
│   - GET /          → Hello World HTML           ││
│   - GET /health    → Health check JSON          ││
│   - GET /api/info  → Service info JSON          ││
└─────────────────────────────────────────────────┘│
                                                    │
                    Database Connection ────────────┘
```

## Request Flow

### 1. External Request to Gateway

```
User Browser
    │
    │ HTTPS Request
    │ https://your-project.up.railway.app/
    │
    ▼
┌─────────────────┐
│  Railway Edge   │  (SSL Termination, Load Balancing)
└────────┬────────┘
         │ HTTP
         ▼
┌─────────────────┐
│  Gateway:80     │  (Nginx)
└────────┬────────┘
         │
         │ Proxy Pass
         │ http://frontend:3000/
         │
         ▼
┌─────────────────┐
│  Frontend:3000  │  (Node.js + Express)
└────────┬────────┘
         │
         │ Response
         │ HTML/JSON
         │
         ▼
    User Browser
```

### 2. Health Check Flow

```
Railway Health Monitor
    │
    │ GET /health
    │
    ▼
┌─────────────────┐
│  Gateway:80     │ ──→ Returns "Gateway healthy"
└─────────────────┘

Railway Health Monitor
    │
    │ GET /health (via Gateway)
    │
    ▼
┌─────────────────┐
│  Frontend:3000  │ ──→ Returns {"status": "healthy"}
└─────────────────┘
```

### 3. Database Connection Flow

```
┌─────────────────┐
│  Frontend:3000  │
└────────┬────────┘
         │
         │ DATABASE_URL
         │ postgresql://user:pass@postgres:5432/testdb
         │
         ▼
┌─────────────────┐
│  PostgreSQL     │
│  Port: 5432     │
└─────────────────┘
```

## Service Communication

### Internal Network (Private)

All services communicate via Railway's internal network:

```
┌──────────────────────────────────────────────────┐
│           Railway Internal Network               │
│                                                  │
│  ┌──────────┐      ┌──────────┐      ┌────────┐│
│  │ Gateway  │─────▶│ Frontend │─────▶│Postgres││
│  │   :80    │      │  :3000   │      │ :5432  ││
│  └──────────┘      └──────────┘      └────────┘│
│                                                  │
│  Service Discovery: hostname = service name     │
└──────────────────────────────────────────────────┘
```

### External Access (Public)

Only the gateway is exposed publicly:

```
Internet
    │
    │ HTTPS
    ▼
┌─────────────────────────────────────────┐
│  Railway Public Edge                    │
│  your-project.up.railway.app            │
└────────────┬────────────────────────────┘
             │
             │ Routes to Gateway service
             ▼
┌─────────────────────────────────────────┐
│  Gateway Service                        │
│  (Only service with public domain)      │
└─────────────────────────────────────────┘
```

## File Structure Mapping

```
deploy_test/
│
├── gateway/                    ┌─────────────────┐
│   ├── Dockerfile          ──▶│  Gateway Image  │
│   ├── nginx.conf          ──▶│  Configuration  │
│   └── railway.json        ──▶│  Deploy Config  │
│                               └─────────────────┘
│
├── frontend/                   ┌─────────────────┐
│   ├── Dockerfile          ──▶│ Frontend Image  │
│   ├── package.json        ──▶│  Dependencies   │
│   ├── server.js           ──▶│  Application    │
│   └── railway.json        ──▶│  Deploy Config  │
│                               └─────────────────┘
│
└── postgres/                   ┌─────────────────┐
    ├── README.md          ──▶│  Instructions   │
    └── railway.json       ──▶│  Deploy Config  │
                               └─────────────────┘
```

## Deployment Sequence

```
Step 1: Create Railway Project
    │
    ▼
Step 2: Deploy Frontend Service
    │   - Build Docker image
    │   - Start container
    │   - Wait for health check
    │
    ▼
Step 3: Deploy Gateway Service
    │   - Build Docker image
    │   - Start container
    │   - Wait for health check
    │   - Generate public domain
    │
    ▼
Step 4: Provision PostgreSQL
    │   - Railway creates managed instance
    │   - Inject DATABASE_URL
    │
    ▼
Step 5: Services Ready
    │   - All health checks passing
    │   - Public URL accessible
    │   - Services communicating
```

## Scaling Considerations

### Horizontal Scaling

```
                    ┌──────────────┐
                    │   Gateway    │
                    └──────┬───────┘
                           │
            ┌──────────────┼──────────────┐
            │              │              │
            ▼              ▼              ▼
    ┌──────────┐   ┌──────────┐   ┌──────────┐
    │Frontend 1│   │Frontend 2│   │Frontend 3│
    └──────────┘   └──────────┘   └──────────┘
            │              │              │
            └──────────────┼──────────────┘
                           │
                           ▼
                    ┌──────────┐
                    │PostgreSQL│
                    └──────────┘
```

### Vertical Scaling

Each service can be scaled independently:
- Gateway: Increase CPU/Memory for more concurrent connections
- Frontend: Increase CPU/Memory for more request processing
- PostgreSQL: Increase storage/memory for larger datasets

## Environment Variables Flow

```
Railway Dashboard
    │
    │ Set Variables
    │
    ▼
┌─────────────────────────────────────┐
│  Service Environment                │
│  ┌───────────────────────────────┐  │
│  │ PORT=3000                     │  │
│  │ NODE_ENV=production           │  │
│  │ DATABASE_URL=postgresql://... │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
    │
    │ Injected at Runtime
    │
    ▼
┌─────────────────────────────────────┐
│  Container Process                  │
│  process.env.DATABASE_URL           │
└─────────────────────────────────────┘
```

## Monitoring & Logging

```
┌─────────────────────────────────────────┐
│         Railway Dashboard               │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │  Service Metrics                │   │
│  │  - CPU Usage                    │   │
│  │  - Memory Usage                 │   │
│  │  - Network Traffic              │   │
│  │  - Request Count                │   │
│  └─────────────────────────────────┘   │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │  Service Logs                   │   │
│  │  - stdout/stderr                │   │
│  │  - Real-time streaming          │   │
│  │  - Historical logs              │   │
│  └─────────────────────────────────┘   │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │  Health Checks                  │   │
│  │  - Gateway: /health             │   │
│  │  - Frontend: /health            │   │
│  │  - PostgreSQL: pg_isready       │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

## Comparison: Test vs Full Deployment

### Test Deployment (Current)
```
Internet → Gateway → Frontend → PostgreSQL
           (Nginx)   (Node.js)   (Managed)
```

### Full La Suite Deployment
```
Internet → Gateway → Drive Frontend → Drive Backend → PostgreSQL
           (Nginx)   (Next.js)       (Django)         (Shared)
                  ↘                ↗
                    Drive Worker
                    (Celery)
                  ↗                ↘
           → Docs Frontend → Docs Backend → Redis
             (Next.js)       (Django)       (Shared)
                  ↘                ↗
                    Docs Worker
                    (Celery)
                  ↗
                    Y-Provider
                    (WebSocket)
                  ↗
           → Keycloak → PostgreSQL
             (OIDC)     (Separate DB)
```

---

**Complexity**: Simple (3 services)
**Purpose**: Validate Railway deployment process
**Next**: Full La Suite deployment with 11 services

