# Architecture Overview — MyTradeMetrics

MyTradeMetrics is a single-service full-stack application combining a React 19 Single-Page Application (SPA) with an Express 4 API server.

## High-Level Topology

```text
+-------------------------------------------------------------------+
| Browser Client (React 19 + TypeScript + Vite + Tailwind CSS v4)  |
|                                                                   |
|  - Navigation State (NavView in src/App.tsx)                      |
|  - Trading Journal, Analytics, MT5 Parsers, Psychology Workbench   |
|  - Browser localStorage (tradeledger_* keys)                      |
|  - In-memory Billing Bearer Token (useBillingSession hook)        |
+-------------------------+-----------------------------------------+
                          | HTTP / JSON (/api/*)
                          v
+-------------------------------------------------------------------+
| Express Server (server.ts, Port 3000 / $PORT)                     |
|                                                                   |
|  1. GET /api/health                                               |
|  2. MT5 EA Bridge (/api/mt5/*) -> In-memory Map (bridgeRegistry)  |
|  3. Billing Router (/api/billing/*) -> server/billing/routes.ts   |
|     - Auth & Sessions (in-memory 24h Map + scrypt hashes)         |
|     - Plans & Entitlements (server/billing/plans.ts)              |
|     - Sandbox USDT (BEP-20) Provider (server/billing/provider.ts) |
|     - Atomic JSON File Store -> .data/billing-db.json             |
|  4. Frontend Delivery:                                            |
|     - NODE_ENV !== production -> Vite dev middleware (middleware) |
|     - NODE_ENV === production -> express.static('dist') + SPA     |
+-------------------------------------------------------------------+
```

## Frontend Architecture (`src/`)

- **Root Controller (`src/App.tsx`):**
  - Manages `activeView` (`NavView`), scoped `selectedAccountIds`, trading state (`trades`, `mt5Accounts`, `transactions`, `strategyLibrary`, `psychologyEntries`, `tradePsychologyRecords`, `psychologyReviews`, `accountSettings`), modals/drawers, and toast notifications.
  - Synchronizes journal state with browser `localStorage` on change.
- **Navigation (`src/components/layout/Sidebar.tsx`, `TopBar.tsx`):**
  - Left sidebar groups views into **Journal**, **Intelligence**, **Accounts**, and **Billing**, plus multi-account workspace scoping toggles.
  - Client-side view switching via React state (not URL path routing); all non-API HTTP routes in production serve `dist/index.html`.
- **Views (`src/components/views/`):**
  - `DashboardView`, `TradeHistoryView`, `AnalyticsView`, `TradingCalendarView`, `PsychologyJournalView`, `SetupLibraryView`, `ReportsView`, `MT5AccountsView`, `PricingView`, `CryptoCheckoutView`, `BillingSubscriptionView`, `AdminBillingView`.
- **Client Utilities (`src/utils/`):**
  - `analytics.ts`: Trade performance metrics, drawdown, R-distribution, equity curve, emotion correlations, and CSV exports (`escapeCsvCell`).
  - `mt5Parser.ts`: Browser-side MT5 HTML (`DOMParser` + UTF-16LE/BE BOM detection), CSV, and broker PDF (`pdfjs-dist`) parsers.
  - `mql5Template.ts`: Generates downloadable `MyTradeMetrics_ReadOnly_Bridge.mq5` Expert Advisor source files.
  - `psychologyAnalytics.ts` & `psychologyJournalHelpers.ts`: Independent 0–10 scoring (`emotionalControl`, `ruleAdherence`, `patience`, `executionQuality`) and behavioral review/backup utilities.
  - `billingClient.ts`: Fetch wrapper for `/api/billing/*` using in-memory Bearer authorization headers.

## Backend Architecture (`server.ts`, `server/billing/`)

- **Single Entry Point (`server.ts`):**
  - Uses Node 22 native TypeScript execution (`node server.ts`) in production and `tsx server.ts` in development.
  - Exposes `/api/health`, `/api/mt5/bridge/create-token`, `/api/mt5/ea/push`, `/api/mt5/ea/pull/:accountId`, and mounts `/api/billing`.
- **Billing Module (`server/billing/`):**
  - `plans.ts`: Static USD catalog (`Free`, `Starter`, `Pro`, `Elite`) and entitlement checkers.
  - `provider.ts`: `CryptoPaymentProvider` interface with `SandboxUsdtBep20Provider` and `ProductionUsdtBep20ProviderStub` (throws intentionally in `production` mode).
  - `auth.ts`: Password/passcode hashing (`scryptSync`), constant-time comparisons (`timingSafeEqual`), 24h in-memory Bearer sessions, and first-run admin claim logic.
  - `store.ts`: Atomic temp-file write + rename persistence to `${BILLING_DATA_DIR || '.data'}/billing-db.json`.
  - `routes.ts`: Express router enforcing `requireAuth` / `requireAdmin`, expiration checks, and audit logging.
