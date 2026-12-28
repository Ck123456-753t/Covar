# COVARA backend

The backend is an Express 5 service for COVARA. It is intentionally separated
from the static PWA in `/frontend`.

## Development

```sh
npm install
cp .env.example .env
npm test
npm run dev
```

The default port is `5001`. MongoDB is optional in development: if it is not
reachable, the server starts in a clearly reported degraded state and the
readiness endpoint returns `503`. Production startup requires a working
`MONGODB_URI`.

## Health endpoints

- `GET /api/v1/health/live` — process liveness; no database required.
- `GET /api/v1/health/ready` — readiness; returns `503` when MongoDB is not connected.
- `GET /api/v1/health` — public operational summary with `Cache-Control: no-store`.

Authentication, invitation redemption, ciphertext delivery, and Socket.IO
authorization are not implemented yet. They must not be simulated by the
frontend or treated as complete.
