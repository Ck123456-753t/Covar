# COVARA backend

Express 5 service for the COVARA PWA. It uses MongoDB/Mongoose, HTTP-only
sessions, Socket.IO, and strict JSON validation.

## Development

```sh
npm install
cp .env.example .env
npm test
npm run dev
```

The default port is `5001`; the configured MongoDB database is `Covar`.
Development can start without MongoDB and reports `503` for database-backed
operations. Production refuses missing MongoDB/session/origin configuration and
refuses the development scrypt hasher.

## Health endpoints

- `GET /api/v1/health/live` — process liveness; no database required.
- `GET /api/v1/health/ready` — readiness; `503` while MongoDB is unavailable.
- `GET /api/v1/health` — non-sensitive operational summary with `no-store`.

The deployed static frontend is `https://covar-mobile.vercel.app` and the API is
`https://covar-u20c.onrender.com/api/v1`. Production must allow the frontend in
`CLIENT_ORIGIN`; its session cookie is `SameSite=None; Secure` because the
frontend and API are on different sites.

All private responses use `Cache-Control: no-store`. The service stores message
ciphertext and protocol metadata only; full Signal Protocol E2EE is still an
explicit integration boundary and is not represented as complete.