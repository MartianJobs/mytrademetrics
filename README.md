# MyTradeMetrics

> **Track Your Trades. Understand Your Edge.**

MyTradeMetrics is a full-stack trading journal, MetaTrader 5 (MT5) statement reconciliation platform, behavioral psychology analytics workbench, and SaaS subscription prototype built with React 19, TypeScript, Tailwind CSS v4, Vite, and Express.

**Current Development Status:** Beta / Active Development — Core trading analytics, multi-account scoping, MT5 HTML/CSV/PDF parsing, EA Bridge sync, and behavioral psychology journaling are functional with browser-local journal persistence (`localStorage`). Subscription checkout and management operate in **Sandbox Mode (`DEMO PAYMENT — NO REAL CRYPTO TRANSFER`)** backed by a server-side JSON store.

---

## 1. Project Overview

### Purpose & Problem It Solves
Discretionary and prop-firm traders frequently track executions in scattered spreadsheets while neglecting emotional state, rule adherence, and multi-account drawdown discipline. MyTradeMetrics brings performance metrics, strategy playbooks (ICT, SMC, CRT, MSNR, and General Price Action), MT5 statement imports, and trade-linked psychological scoring into a single high-contrast dark-mode workspace.

### Target Audience
- Futures, Forex, Equities, Options, and Crypto traders tracking execution quality and R-multiples.
- Prop-firm challenge and funded-account traders managing multiple accounts under daily max-loss constraints.
- ICT, SMC, CRT, and MSNR discretionary traders evaluating playbook adherence separately from monetary P&L.

### Core Value Proposition
- **P&L-Independent Psychology Scoring:** Emotional control, rule adherence, patience, and execution quality are scored strictly from process inputs—never penalized or inflated by trade outcome.
- **Flexible MT5 Ingestion:** Import MetaTrader 5 HTML Detailed Reports (with UTF-16LE/BE BOM decoding), CSV exports, broker PDF statements (`pdfjs-dist`), or stream closed deals from an MT5 Expert Advisor (`.mq5`) read-only bridge.
- **Multi-Account Workspace Scoping:** Analyze individual accounts or aggregate multiple Personal, Prop Challenge, Funded, Demo, Competition, and Backtesting accounts together.
- **Transparent Sandbox Billing Architecture:** Full-stack Express API demonstrating USD pricing tiers (`Free`, `Starter`, `Pro`, `Elite`), entitlement checks, admin oversight, and simulated `USDT (BEP-20)` checkout workflows.

---

## 2. Detailed Feature Descriptions

| Feature Area | Implementation Status | Storage / Execution Scope | Summary |
|---|---|---|---|
| **Dashboard & Performance KPIs** | Implemented | Browser `localStorage` | Equity curve, net P&L, profit factor, win rate, average R-multiple, max drawdown, daily loss limit gauge, recent executions, and behavioral snapshots. |
| **Trading Journal & Ledger** | Implemented | Browser `localStorage` | Log/edit manual or preset executions, assign multi-level strategy hierarchy, track commissions/swaps/fees, grade setups (`A+`–`C`), tag mistakes, and attach ICT context (HTF/Daily bias, BOS/CHoCH/MSS, Premium/Discount zone, killzone, PD arrays, session highs/lows). |
| **Trade History & CSV Export** | Implemented | Browser `localStorage` | Searchable, filterable execution table with detail drawer, delete/edit controls, per-trade psychology trigger, and formula-injection-safe CSV export. |
| **Analytics & Playbook Breakdown** | Implemented | Browser `localStorage` | 5-level cascading filters (Main Strategy → Category → Setup → Variant → Execution Type + Grade), R-multiple distribution, day-of-week metrics, session/asset breakdowns, and ICT bias/zone/structure/killzone analysis. |
| **Trading Calendar** | Implemented | Browser `localStorage` | Monthly calendar grid showing daily net P&L, trade counts, win/loss shading, quick trade logging on specific dates, and trade-linked psychology access. |
| **Psychology Journal** | Implemented | Browser `localStorage` + JSON Backup | Standalone check-ins (`Pre-Market`, `Intraday Check`, `Post-Market`), trade-linked 3-phase assessments (Pre-Trade, Execution, Post-Trade), daily/weekly/monthly review notes, rule-violation tracking, emotional trigger correlations, and full JSON backup export/restore. |
| **Setup & Strategy Library** | Implemented | Browser `localStorage` | Pre-seeded ICT, SMC, CRT, MSNR, and General Price Action taxonomy (`Main Strategy -> Category -> Setup -> Variant`) with checklists, favorites, custom additions, and reset-to-default support. |
| **MT5 HTML / CSV / PDF Import** | Implemented | Client-side parsing (`DOMParser` / `pdfjs-dist`) | Validates MT5 report structure, detects trades vs. deposits/withdrawals/credits, deduplicates tickets per account, and extracts broker/account metadata. |
| **MT5 Read-Only EA Bridge** | Prototype (In-Memory) | Express `bridgeRegistry` `Map` | Generates read-only Bearer tokens and downloadable `MyTradeMetrics_ReadOnly_Bridge.mq5` templates; receives snapshots and closed deals via `POST /api/mt5/ea/push`. **Note:** Buffered bridge state resets on server restart. |
| **Reports & Print/CSV Export** | Implemented | Client-side calculation | Filterable account, date range, symbol, session, strategy, and grade reports with print-friendly layout (`window.print()`) and CSV report download. |
| **Multi-Account Management** | Implemented | Browser `localStorage` | Create, edit, focus, scope, and delete MT5 accounts with initial/current balance, equity, leverage, and daily max loss tracking. |
| **Pricing, Checkout & Billing** | **Sandbox Mode Only** | Express API + `.data/billing-db.json` | USD pricing (`Free $0`, `Starter $4.99/mo`, `Pro $11.99/mo`, `Elite $24.99/mo`), monthly/annual toggle, simulated `USDT (BEP-20)` checkout (`DEMO PAYMENT — NO REAL CRYPTO TRANSFER`), subscription status (`Active (Sandbox)`), downgrade/cancel, and Admin Billing dashboard. |

> **Important Note on Persistence & Billing:**
> - **Journal & MT5 Trade Data** live in browser `localStorage` under `tradeledger_*` keys (kept for compatibility with existing saved data) and do **not** sync across browsers or devices.
> - **Subscription Checkout** is strictly a **Sandbox Simulator** (`BILLING_MODE=sandbox`). No real cryptocurrency wallets, private keys, or blockchain transfers exist.

---

## 3. Technology Stack

### Frontend
- **Framework:** React `19.0.1` + TypeScript `~7.0.2`
- **Build Tool:** Vite `8.3.0` (`@vitejs/plugin-react`)
- **Styling:** Tailwind CSS `4.3.3` (`@tailwindcss/vite`)
- **UI & Motion:** `lucide-react` `0.546.0`, `motion` `12.23.24`
- **PDF Parsing:** `pdfjs-dist` `6.5.438`

### Backend
- **Runtime:** Node.js `>=22.18.0` (native ES modules & TypeScript strip-types execution in `start`)
- **HTTP Server:** Express `4.21.2` (`server.ts`)
- **Dev Runner:** `tsx` `4.21.0`
- **Env Loader:** `dotenv` `17.2.3`
- **Auth & Hashing:** Node built-in `node:crypto` (`scryptSync`, `timingSafeEqual`, `sha256`, `randomBytes`)

### Storage
- **Trading Data:** Browser `localStorage` (`tradeledger_*` keys)
- **Billing & Auth:** Server-side JSON flat file (`.data/billing-db.json` or `$BILLING_DATA_DIR/billing-db.json`)
- **Active Sessions & EA Bridge:** In-memory `Map` instances on the Express server

> **Legacy Dependency Note:** `@google/genai` is listed in `package.json` from the initial workspace template, and `GEMINI_API_KEY` / `APP_URL` appear as optional placeholders in `.env.example`, though no runtime code currently invokes Gemini APIs or reads `APP_URL`.

---

## 4. System Requirements

- **Node.js:** `>=22.18.0` (verified on `v22.23.5`; required so `node server.ts` executes natively in production)
- **Package Manager:** `npm` (or `bun`; repository includes `bun.lock`)
- **Browser:** Modern Chromium, Firefox, or Safari desktop/mobile browser with `localStorage` and ES2022 support
- **Operating System:** Linux, macOS, or Windows (WSL recommended for shell scripts)

---

## 5. Installation & Quick Start

1. **Clone the repository:**
   ```bash
   git clone https://github.com/<GITHUB_USERNAME>/<REPO_NAME>.git
   cd <REPO_NAME>
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` if you want to set a custom `ADMIN_PASSCODE` or `PORT`. For local development, leaving `ADMIN_PASSCODE` blank lets you claim the admin credential once through the UI.

4. **Run the development server (Express API + Vite middleware on port 3000):**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Run verification checks (TypeScript lint, automated tests, production build):**
   ```bash
   npm run lint
   npm test
   npm run build
   ```

6. **Run in production mode locally:**
   ```bash
   NODE_ENV=production npm start
   ```

---

## 6. Environment Variables

| Variable | Required | Default | Description | Where Used |
|---|---|---|---|---|
| `PORT` | No | `3000` | HTTP port bound by Express (`0.0.0.0`). | `server.ts` |
| `NODE_ENV` | Recommended in Prod | `development` | Set to `production` to serve built `dist/` static files instead of Vite dev middleware. | `server.ts` |
| `BILLING_MODE` | No | `sandbox` | `sandbox` enables simulated USDT (BEP-20) checkout; `production` intentionally blocks the simulator until a real processor is wired. | `server/billing/routes.ts`, `provider.ts` |
| `ADMIN_PASSCODE` | **Required in Prod** | `""` (empty) | Server-side secret for Admin Billing Dashboard login. Leave blank locally for first-run inline claim. | `server/billing/auth.ts`, `routes.ts` |
| `BILLING_DATA_DIR` | No | `./.data` | Directory path where `billing-db.json` is stored (useful for mounted persistent volumes). | `server/billing/store.ts` |
| `DISABLE_HMR` | No | `false` | Set `true` in hosted iframe previews to disable Vite HMR WebSockets and file watching. | `vite.config.ts` |
| `GEMINI_API_KEY` | No (Unused) | `""` | Legacy template placeholder; not currently read by runtime code. | `.env.example` |
| `APP_URL` | No (Unused) | `""` | Legacy template placeholder; not currently read by runtime code. | `.env.example` |

See [`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md) for full details.

---

## 7. Folder Structure

```text
.
├── .github/workflows/ci.yml      # GitHub Actions CI (typecheck, test, build)
├── docs/                         # Architecture, features, DB, security, deployment, roadmap
├── server/
│   └── billing/
│       ├── auth.ts               # scrypt password hashing, in-memory Bearer sessions, admin auth
│       ├── plans.ts              # USD tier definitions & entitlement evaluators
│       ├── provider.ts           # SandboxUsdtBep20Provider & production stub
│       ├── routes.ts             # /api/billing Express router
│       ├── store.ts              # Atomic JSON flat-file persistence (.data/billing-db.json)
│       └── types.ts              # Backend billing & audit log types
├── src/
│   ├── components/
│   │   ├── billing/              # Billing session bar, deposit address sandbox card, router
│   │   ├── charts/               # Equity curve SVG chart
│   │   ├── common/               # Reusable searchable select controls
│   │   ├── layout/               # Sidebar & TopBar navigation
│   │   ├── modals/               # Trade form modal, detail drawer, account settings modal
│   │   ├── psychology/           # Psychology entry drawer, trade assessment modal, review panel
│   │   └── views/                # 12 primary views (Dashboard, History, Analytics, Calendar, etc.)
│   ├── data/                     # Seed trading dataset & ICT/SMC/CRT/MSNR strategy library
│   ├── hooks/                    # Billing session state hook (in-memory Bearer token)
│   ├── types/                    # Frontend trading & billing TypeScript interfaces
│   └── utils/                    # Analytics math, MT5 HTML/CSV/PDF parsers, MQL5 generator, billing client
├── tests/
│   └── app.test.ts               # Node test runner suite (analytics, MT5 CSV, psychology, billing API)
├── .dockerignore
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
├── Dockerfile
├── index.html
├── LICENSE
├── metadata.json
├── package.json
├── render.yaml
├── SECURITY.md
├── server.ts                     # Express entrypoint + MT5 EA Bridge + Vite/static SPA serving
├── tsconfig.json
└── vite.config.ts
```

---

## 8. Database & Persistence Overview

MyTradeMetrics **does not use an external SQL/NoSQL database** in its current release:

1. **Billing & Authentication Store (`server/billing/store.ts`):**
   - Persists to `.data/billing-db.json` (or `$BILLING_DATA_DIR/billing-db.json`) via atomic temporary-file write + rename.
   - Collections: `users`, `subscriptions`, `orders`, `auditLogs` (capped at 500 recent entries), and `adminCredential`.
2. **Ephemeral Server State:**
   - **Bearer Sessions (`server/billing/auth.ts`):** In-memory `Map` with 24-hour TTL (cleared on server restart).
   - **MT5 EA Bridge (`server.ts`):** In-memory `Map` capped at 200 accounts and 5,000 deals/account (cleared on server restart).
3. **Browser `localStorage` (`src/App.tsx`, `src/utils/psychologyAnalytics.ts`, `src/data/strategyLibrary.ts`):**
   - Stores trades, MT5 accounts, deposits/withdrawals, workspace settings, strategy library, psychology entries, trade psychology assessments, and behavioral review notes per browser profile.

See [`docs/DATABASE.md`](docs/DATABASE.md) for schema details and migration recommendations.

---

## 9. Authentication & Security Summary

- **HTTP Security Headers (`helmet`):** Configured with a React/Vite-compatible Content Security Policy, `nosniff`, referrer policy, and production HSTS.
- **Application Rate Limiting (`express-rate-limit`):** Protects `/api/billing/auth/login`, `/api/billing/auth/register`, `/api/billing/auth/demo-session`, `/api/billing/admin/login`, `/api/billing/admin/claim`, and `/api/mt5/bridge/create-token`.
- **Authenticated MT5 EA Bridge:** `POST /api/mt5/bridge/create-token` requires a valid user Bearer session and enforces account ownership (`401` unauthenticated, `403` cross-user override), storing only SHA-256 token hashes.
- **Production Admin Guard:** `ADMIN_PASSCODE` is strictly required in `NODE_ENV=production` (first-run browser claiming is disabled and `/admin/login` fails securely with `503` if unset).
- **Password & Session Handling:** Salted `scrypt` password hashes verified with `crypto.timingSafeEqual`; billing Bearer tokens remain strictly in React memory (`useBillingSession`).
- **CSV & HTML Safeguards:** Formula-injection neutralization on CSV exports (`escapeCsvCell`) and `DOMParser` validation on MT5 HTML imports.

### Remaining Security Limitations
- **In-Memory Sessions & EA Bridge:** Sessions (`24h` TTL) and buffered EA deals reset on server restart and require single-instance deployment until backed by Redis/PostgreSQL.
- **Flat-File Billing DB:** `.data/billing-db.json` is unencrypted JSON on disk and requires a persistent volume on containerized hosts.
- **Browser `localStorage` Scope:** Trading journal data (and `bridgeToken` convenience copies for `.mq5` downloads) live in browser `localStorage` per browser profile rather than user-isolated server storage.

See [`SECURITY.md`](SECURITY.md) and [`docs/SECURITY.md`](docs/SECURITY.md) for full details.

---

## 10. Deployment Guide Summary

Because MyTradeMetrics runs an Express backend (`/api/billing/*`, `/api/mt5/*`), **static hosts such as GitHub Pages cannot run the full application**. Deploy to a Node.js-capable host with persistent disk support:

- **Render:** Included [`render.yaml`](render.yaml) configures build (`npm install && npm run build`), start (`npm start`), `/api/health` check, and a persistent disk mounted for `BILLING_DATA_DIR`.
- **Docker:** Included [`Dockerfile`](Dockerfile) builds on `node:22-alpine`, compiles `dist/`, exposes port `3000`, and runs `node server.ts`.
- **Railway / Fly.io / VPS:** Set `NODE_ENV=production`, `BILLING_MODE=sandbox`, a strong `ADMIN_PASSCODE`, and mount a persistent volume at `.data` (or configure `BILLING_DATA_DIR`).

Full deployment walkthroughs and troubleshooting steps are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## License

This project is released under the [MIT License](LICENSE).
