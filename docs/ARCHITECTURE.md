# COVARA Architecture

## Product and runtime

- Product: COVARA — “Your circle. Your conversations.”
- Frontend: standalone static HTML pages, shared CSS, and vanilla JavaScript PWA
  modules. Each user-facing view has its own HTML document under
  `frontend/pages/`; shared navigation is injected by `frontend/js/page-shell.js`.
- Backend: Node.js 24+, Express 5, Mongoose, MongoDB, Socket.IO.
- Backend port: `5001`.
- Database name: `Covar`.
- Deployment targets: Vercel static frontend and Render backend.

## Boundaries

The frontend owns presentation, local theme state, and the future cryptographic
client. The backend owns account/session authorization, membership checks,
ciphertext delivery/storage, retention metadata, operational controls, and
non-content notifications. Administrators can manage accounts and operational
statistics but cannot access private keys or decrypted conversations.

The service worker caches only the public application shell. It excludes API,
Socket.IO, cross-origin, non-GET, and private responses.

Navigation uses real links and a responsive dropdown menu rather than keeping
all views inside one client-side route. This makes browser history, bookmarks,
refreshes, and direct page URLs work without changing the security boundary.

## API structure

Versioned routes are mounted under `/api/v1`: `auth`, `users`, `contacts`,
`conversations`, `messages` through conversation resources, `groups`,
`attachments`, `notifications`, `devices`, `privacy`, and `admin`. Authentication
uses an HTTP-only session cookie backed by MongoDB, with a revocable session
record, CSRF token, secure cookie settings, and route-specific rate limits.

MongoDB is optional only for development bootstrap. The process may remain live
without it, but it never fabricates persistence or success.

## Encryption boundary

Message and attachment APIs require ciphertext/nonce/protocol metadata and do
not accept plaintext content fields. This is a transport/storage boundary, not a
claim of complete E2EE. A maintained Signal Protocol implementation, identity
key lifecycle, multi-device sessions, verified devices, group sender-key
rotation, and encrypted backup recovery must be integrated and tested before
the product claims end-to-end encryption.