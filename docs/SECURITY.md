# Security Architecture & Hardening — MyTradeMetrics

## Implemented Controls

1. **HTTP Security Headers & Content Security Policy (`server/security.ts`, `server.ts`):**
   - Applies `helmet` across all Express routes (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy`, HSTS in production, and frame protection).
   - Production CSP restricts scripts to `'self'`, blocks `<object>` embeds (`object-src 'none'`), and permits Google Fonts stylesheets/fonts, `blob:` PDF worker scripts, and `blob:`/`data:` image/download URLs.
   - Development/AI Studio preview mode preserves compatibility with Vite dev transforms and iframe embedding when `DISABLE_HMR=true`.
2. **Application-Level Rate Limiting (`server/security.ts`, `server/billing/routes.ts`, `server/mt5Bridge.ts`):**
   - `POST /api/billing/auth/login`: 10 requests per 15 minutes per IP.
   - `POST /api/billing/auth/register`: 10 requests per 15 minutes per IP.
   - `POST /api/billing/auth/demo-session`: 20 requests per 15 minutes per IP.
   - `POST /api/billing/admin/login` & `POST /api/billing/admin/claim`: 5 requests per 15 minutes per IP.
   - `POST /api/mt5/bridge/create-token`: 10 requests per 15 minutes per IP.
   - Reverse-proxy support configured via `app.set('trust proxy', 1)`.
3. **Authenticated & Ownership-Verified MT5 EA Bridge (`server/mt5Bridge.ts`):**
   - `POST /api/mt5/bridge/create-token` requires an authenticated user Bearer session (`401` if unauthenticated).
   - Binds each `accountId` to `ownerUserId`; subsequent attempts by a different user to rotate or overwrite that account's bridge token are rejected with `403 Forbidden`.
   - Stores only `SHA-256(token)` hashes on the server (`crypto.timingSafeEqual`), never logs issued tokens, and never requests MetaTrader 5 master passwords.
4. **Production Admin Credential Enforcement (`server/billing/auth.ts`, `server/billing/routes.ts`, `AdminBillingView.tsx`):**
   - In `NODE_ENV=production`, first-run browser admin claiming (`POST /api/billing/admin/claim`) is disabled (`403 Forbidden`).
   - In `NODE_ENV=production`, `POST /api/billing/admin/login` fails securely (`503 Service Unavailable`) if `ADMIN_PASSCODE` is missing or empty—never falling back to any locally claimed DB credential.
5. **Password Hashing & Bounded Session Management (`server/billing/auth.ts`, `src/hooks/useBillingSession.ts`):**
   - User passwords and local preview admin claims use per-record 16-byte random salts with `crypto.scryptSync` (64-byte key) and `crypto.timingSafeEqual`.
   - Billing Bearer tokens (`tl_sess_*`) stay strictly in React memory (never persisted to `localStorage` or `sessionStorage`).
   - Server-side in-memory sessions prune expired entries (24h TTL) and enforce a maximum active session cap (`5,000`).
6. **Input, Export & Store Guards:**
   - CSV cells neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR).
   - MT5 HTML reports parse via browser `DOMParser` (never `innerHTML`) with tag-balance and binary-header validation.
   - Billing JSON store enforces path confinement (`dbFile.startsWith(dataDir + path.sep)`) and atomic temp-file renames.

---

## Known Security & Operational Limitations

| Risk Area | Current State | Impact / Mitigation |
|---|---|---|
| **In-Memory Sessions & Bridge State** | Billing `sessions` Map (`auth.ts`) and MT5 `bridgeRegistry` Map (`mt5Bridge.ts`) reside only in server RAM. | **Not persistent across restarts** and **single-instance only**; server restarts log out active users and clear buffered EA deals. Migrate to Redis/PostgreSQL before multi-replica scaling. |
| **Client-Side `bridgeToken` Storage** | `MT5Account.bridgeToken` is persisted in browser `localStorage` so `.mq5` templates and manual sync pulls work across refreshes. | Accessible to any script running on the same origin / shared browser profile; regenerate token in MT5 Accounts if compromised. |
| **Client-Side Journal Isolation** | Trades, accounts, and psychology records live in browser `localStorage` and are not isolated per authenticated billing user on the same browser. | Migrate journal data to user-scoped PostgreSQL tables for multi-user or multi-device isolation. |
| **Flat-File Billing DB** | `.data/billing-db.json` is unencrypted JSON on disk. | Requires persistent volume storage + host disk encryption; migrate to managed PostgreSQL for production scale. |
| **Sandbox Billing Mode** | `BILLING_MODE=sandbox` simulates `USDT (BEP-20)` transactions (`DEMO PAYMENT — NO REAL CRYPTO TRANSFER`). | Production payments are intentionally disabled until a verified payment processor is implemented. |
