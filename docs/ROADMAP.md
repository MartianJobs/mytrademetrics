# Product & Engineering Roadmap — MyTradeMetrics

This roadmap outlines logical next steps beyond the current beta release. Items are grouped by priority and depend on hosting and product goals.

## Phase 1 — Production Backend & Multi-Device Persistence
- [ ] Migrate `.data/billing-db.json` and browser `localStorage` trading journal models (`trades`, `accounts`, `transactions`, `psychologyEntries`, `tradePsychologyRecords`, `psychologyReviews`, `strategyLibrary`) to PostgreSQL (e.g., Drizzle ORM).
- [ ] Tie trading accounts, trade history, and psychology records directly to authenticated user accounts so data syncs across devices.
- [ ] Persist Bearer/JWT sessions and MT5 EA Bridge buffered deals in Redis or PostgreSQL so server restarts do not interrupt active sessions or drop unsynced deals.

## Phase 2 — Security & Access Hardening
- [ ] Add `express-rate-limit` to `/api/billing/auth/*`, `/api/billing/admin/*`, and `/api/mt5/bridge/create-token`.
- [ ] Require user authentication and account ownership verification on `/api/mt5/bridge/create-token` and `/api/mt5/ea/pull/:accountId`.
- [ ] Add `helmet` security headers, structured request logging, and CSRF/CORS controls.
- [ ] Support email verification and password reset flows for registered accounts.

## Phase 3 — Live Billing & Entitlement Enforcement
- [ ] Implement a real payment processor behind `CryptoPaymentProvider` (replacing `ProductionUsdtBep20ProviderStub`) with signed webhooks and on-chain confirmation verification for `USDT (BEP-20)` or Stripe/fiat alternatives.
- [ ] Enforce subscription entitlement limits (`maxAccounts`, `maxPsychologyEntries`, screenshot storage, report exports) consistently across backend endpoints and UI actions.
- [ ] Add trade screenshot upload storage (S3/R2 object storage) tied to plan `screenshotLimitMb` quotas.

## Phase 4 — Trading Analytics & MT5 Expansion
- [ ] Expand automated test coverage to include MT5 HTML report fixtures, PDF statement fixtures, and React component UI tests (Playwright / Vitest).
- [ ] Add optional AI-assisted post-session review summaries (currently `@google/genai` is installed as a template dependency but unused).
- [ ] Remove unused template dependencies (`@google/genai`) if AI features are not planned for the initial release.
