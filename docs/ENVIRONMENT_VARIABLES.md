# Environment Variables — MyTradeMetrics

All runtime environment variables are loaded via `dotenv` in `server.ts` or read by `vite.config.ts`. Never commit real `.env` files to Git; use `.env.example` as a template.

## Active Application Variables

### `PORT`
- **Required:** No
- **Default:** `3000`
- **Used in:** `server.ts`
- **Purpose:** TCP port the Express HTTP server listens on (`0.0.0.0`). Hosting platforms like Render and Railway automatically inject `PORT`.

### `NODE_ENV`
- **Required:** Recommended in production
- **Default:** `development`
- **Allowed Values:** `development`, `production`
- **Used in:** `server.ts`
- **Purpose:** When not equal to `'production'`, Express mounts Vite's dev middleware for live module compilation. When set to `'production'`, Express serves the prebuilt static bundle from `dist/` and falls back to `dist/index.html` for SPA routes.

### `BILLING_MODE`
- **Required:** No
- **Default:** `sandbox`
- **Allowed Values:** `sandbox`, `production`
- **Used in:** `server/billing/routes.ts`, `server/billing/provider.ts`
- **Purpose:** Controls payment checkout behavior.
  - `sandbox`: Activates `SandboxUsdtBep20Provider`, allowing simulated checkout order states (`pending`, `confirm`, `fail`, `expire`, `cancel`) with clear `DEMO PAYMENT — NO REAL CRYPTO TRANSFER` notices.
  - `production`: Intentionally disables the sandbox simulator (`403 Forbidden`) and throws from `getActivePaymentProvider()` because no live crypto processor is integrated yet.

### `ADMIN_PASSCODE`
- **Required:** **Strongly recommended / required for public deployments**
- **Default:** `""` (unset)
- **Used in:** `server/billing/auth.ts`, `server/billing/routes.ts`
- **Purpose:** Server-side secret used to authenticate into the Admin Billing Dashboard (`POST /api/billing/admin/login`).
  - Verified using SHA-256 + `crypto.timingSafeEqual`.
  - When left blank locally and no `adminCredential` exists in `.data/billing-db.json`, the first visitor to the Admin Billing view can claim a hashed password once via `POST /api/billing/admin/claim`.
  - Setting `ADMIN_PASSCODE` in production secrets immediately disables first-run claiming and takes precedence over any stored DB credential.

### `BILLING_DATA_DIR`
- **Required:** No
- **Default:** `<project-root>/.data`
- **Used in:** `server/billing/store.ts`
- **Purpose:** Overrides the directory where `billing-db.json` is stored. Useful for mounting a persistent disk on Render/Docker (for example `/var/data/mytrademetrics`) or isolating integration tests in temporary directories.

### `DISABLE_HMR`
- **Required:** No
- **Default:** `false`
- **Used in:** `vite.config.ts`
- **Purpose:** When `'true'`, disables Vite HMR WebSocket servers and file watching during development (useful in hosted iframe previews or automated test runners).

---

## Legacy / Template Variables (Currently Unused)

The following variables exist in template metadata (`.env.example`) from initial project scaffolding, **but are not currently imported or read anywhere in `src/`, `server/`, or `server.ts`**:

- **`GEMINI_API_KEY`**: Reserved placeholder if AI-assisted features are added in the future using `@google/genai`.
- **`APP_URL`**: Reserved placeholder for self-referential deployment URL metadata.
