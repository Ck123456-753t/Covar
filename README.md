# COVARA

**Your circle. Your conversations.**

COVARA is a private communications platform for family and friends, built as a
vanilla-JavaScript Progressive Web App with an Express 5/MongoDB backend.

## Current implementation

- Open registration: first name, last name, email, international phone number
  (Kenya `+254` is the default), and a 12-character minimum passphrase.
- Normalized unique email and E.164 phone indexes.
- HTTP-only, expiring, revocable sessions with CSRF protection and auth rate
  limiting.
- Contacts and requests, direct/group conversation records, paginated messages,
  ciphertext-only message transport, delivery/read metadata, reactions, editing,
  deletion, disappearing-message retention, groups, encrypted attachment
  metadata, privacy settings, devices, notifications, and restricted admin
  statistics.
- Authenticated Socket.IO connections with conversation membership checks for
  room joins, typing, presence, and message acknowledgements.
- Installable PWA shell with light/dark/system themes and an offline public shell.
- Standalone frontend pages under `frontend/pages/` with browser navigation,
  direct URLs, refresh-safe state, and a responsive dropdown menu linking to
  dashboard, conversations, contacts, requests, groups, notifications, profile,
  settings, privacy, devices, and security.

**End-to-end encryption is not claimed as complete.** The backend accepts and
stores ciphertext plus protocol metadata and never accepts a plaintext message
field, but a maintained Signal Protocol implementation and its verification
suite remain to be integrated before COVARA can claim full E2EE.

## Development

```sh
cd backend
npm install
cp .env.example .env
npm test
npm run dev
```

The backend listens on port `5001` by default. The MongoDB database name is
`Covar`. Development startup remains available when MongoDB cannot be reached;
health reports the degraded state and database-backed operations return an
explicit `503 DATABASE_UNAVAILABLE`. Production requires MongoDB, a secure
session secret, a configured client origin, and the Argon2id password adapter.

Serve `/frontend` from a static server during development, for example:

```sh
python3 -m http.server 8080 --directory frontend
```

Set `CLIENT_ORIGIN=https://covar-mobile.vercel.app,http://localhost:8080` in the
backend environment. Production sessions use secure cross-site cookies so the
static Vercel frontend can persist the Render session; keep `TRUST_PROXY=true`
when deploying behind Render's proxy.

## Testing and deployment

Backend tests use Node's built-in test runner: `cd backend && npm test`.
The frontend has no build step and can be deployed to Vercel as a static site.
The backend can be deployed to Render with `npm start`, port `5001`, and the
variables documented in `backend/.env.example`. Do not commit `.env` files or
credentials. Rotate any credential that has ever been stored in a local ignored
environment file.

See `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, and `docs/ENCRYPTION.md` for
boundaries, operational requirements, and known limitations.