# COVARA Encryption Boundary

## Current status

Encryption is **in development**. The server-side message and attachment
interfaces require ciphertext, nonces, and protocol metadata and reject a
plaintext `text` message field. This protects the current storage contract but
does not by itself establish end-to-end encryption.

## Required completion work

Before claiming E2EE, integrate a maintained and audited Signal Protocol
implementation suitable for browsers and multi-device use. Verify identity-key
creation, pre-key/session establishment, sender encryption and recipient
decryption, unauthorized-recipient failure, device verification/revocation,
group key rotation after member removal, encrypted attachments, and deliberate
encrypted backup recovery. Private keys must remain on trusted devices and must
never be returned by an API or exposed to administrators.

Push notifications must contain only generic metadata such as “New message”.
The service worker must not cache private API responses, ciphertext, keys, or
attachments.