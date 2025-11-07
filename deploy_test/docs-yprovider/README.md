# Docs Y-Provider Service

WebSocket server for real-time collaboration in the Docs application, powered by Yjs and HocusPocus.

## Railway Deployment

### Build Configuration

This Dockerfile **automatically clones the Docs repository** during the build process.

**No manual configuration needed** - the build context stays as `deploy_test/docs-yprovider/`.

### Environment Variables

- `COLLABORATION_BACKEND_BASE_URL=http://docs-backend.railway.internal:8000` (or use Railway private networking)
- `COLLABORATION_SERVER_SECRET=<secure-secret>` (must match `docs-backend`)
- `Y_PROVIDER_API_KEY=<secure-key>` (must match `docs-backend`)
- `PORT=4444` (default WebSocket port, Railway will assign dynamically)

### Notes

- Y-Provider handles WebSocket connections for real-time document collaboration
- Requires session affinity if scaled to multiple replicas
- Communicates with `docs-backend` for authorization and document state
- Accessible via gateway at `/collaboration/` (WebSocket upgrade)

### Troubleshooting

**WebSocket connection fails**:
- Verify `COLLABORATION_BACKEND_BASE_URL` is correct and accessible
- Check that `COLLABORATION_SERVER_SECRET` matches in both `docs-backend` and `docs-yprovider`
- Verify `Y_PROVIDER_API_KEY` matches between services
- Check gateway nginx configuration for WebSocket upgrade headers

