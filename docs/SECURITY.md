# COVARA Security

## Implemented controls

- Registration is open and has no invitation code, invitation model, or approval
  step.
- Email is normalized and unique; phone input is normalized to E.164 and unique.
- Passwords are never stored in plaintext. Development uses Node.js scrypt; a
  production configuration must use a working Argon2id adapter and will refuse
  scrypt rather than silently downgrade.
- Sessions are HTTP-only, expiring, stored through MongoDB in production, and
  revocable individually or for all devices. Session identifiers are persisted
  only as SHA-256 hashes.
- Mutating cookie-authenticated requests require a CSRF token. Authentication
  routes have dedicated rate limits in addition to the global limiter.
- Authorization checks verify active sessions and conversation/group membership.
  Socket.IO connections authenticate and each room/event checks membership.
- Message records require ciphertext, nonce, and protocol metadata. No plaintext
  message field is accepted or logged. Private responses and health data use
  `Cache-Control: no-store`.
- The service worker never caches API, Socket.IO, cross-origin, or non-GET data.
- Admin routes expose operational statistics and account controls only; they do
  not expose private keys, message plaintext, or decrypted conversations.

## Known security boundary

Full end-to-end encryption is **in development**, not complete. The repository
does not yet integrate a maintained, audited Signal Protocol implementation or
pass sender/recipient, device revocation, group membership, and encrypted
attachment cryptographic verification tests. Do not market the current
ciphertext transport as complete E2EE.

Before production, add the vetted protocol package, formal key lifecycle and
recovery design, push notifications without message content, shared production
rate-limit/session stores, security review, dependency scanning, and external
penetration testing.