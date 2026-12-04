# Database & Persistence Architecture — MyTradeMetrics

MyTradeMetrics does **not** currently use PostgreSQL, MySQL, MongoDB, SQLite, or Firebase. Instead, persistence is split across three storage layers depending on data domain.

---

## 1. Server-Side Billing Store (`server/billing/store.ts`)

- **Engine:** Local JSON flat file at `${BILLING_DATA_DIR || './.data'}/billing-db.json`
- **Write Safety:** Atomic write-to-temp-file + `fs.renameSync` inside a strict path-confinement guard (`dbFile.startsWith(dataDir + path.sep)`). Cached in memory after first read (`cachedState`).
- **Schema (`BillingDatabaseState` in `server/billing/types.ts`):**
  - `users: BillingUser[]` — Registered trader and admin profiles (`id`, `email`, `displayName`, `role`, salted `scrypt` `passwordHash` + `passwordSalt`, `createdAt`).
  - `subscriptions: UserSubscription[]` — Current plan state (`planId`, `status`, `billingPeriod`, `startedAt`, `expiresAt`, `cancelledAt`, `updatedAt`).
  - `orders: PaymentOrder[]` — Simulated `USDT (BEP-20)` checkout orders (`id`, `usdAmount`, `usdtAmount`, `status`, `statusReason`, `sandboxReference`, `depositAddressPlaceholder`, `expiresAt`, `confirmedAt`).
  - `auditLogs: BillingAuditLog[]` — Chronological actor/action log capped at the most recent **500** entries.
  - `adminCredential` — Optional single first-run claimed admin hash/salt/email (ignored when `ADMIN_PASSCODE` env var is configured).

---

## 2. Ephemeral Server Memory (`server.ts`, `server/billing/auth.ts`)

Data stored in process memory resets whenever the Node.js server restarts:

- **Billing Sessions (`sessions` Map in `server/billing/auth.ts`):**
  - Maps opaque `tl_sess_*` Bearer tokens to `{ userId, email, displayName, role, expiresAtMs }` with a **24-hour TTL**.
- **MT5 EA Bridge Buffer (`bridgeRegistry` Map in `server.ts`):**
  - Maps `accountId` to `{ tokenHash (SHA-256), createdAt, lastSyncAt, snapshot, deals[] }`.
  - Bounded to **200** active bridge accounts and **5,000** buffered closed deals per account.

---

## 3. Client-Side Trading Journal (`localStorage`)

All personal trading journal data is stored locally in the user's browser under `localStorage`. Keys retain the `tradeledger_*` prefix to preserve existing user data without migration breakage:

| `localStorage` Key | Source File | Contents |
|---|---|---|
| `tradeledger_trades_v1` | `src/App.tsx` | All manual and imported `Trade[]` executions |
| `tradeledger_mt5_accounts_v2` | `src/App.tsx` | Configured `MT5Account[]` profiles & balances |
| `tradeledger_mt5_tx_v2` | `src/App.tsx` | Account `AccountTransaction[]` deposits/withdrawals/credits |
| `tradeledger_selected_accounts_v2` | `src/App.tsx` | Currently scoped account IDs |
| `tradeledger_account_v1` | `src/App.tsx` | Workspace `AccountSettings` (`accountName`, `startingBalance`, `dailyMaxLoss`) |
| `tradeledger_strategy_library_v1` | `src/data/strategyLibrary.ts` | `StrategyLibrary` (Main Strategies, Categories, Setups, Variants) |
| `tradeledger_psych_v1` | `src/App.tsx` | Standalone `PsychologyEntry[]` check-ins |
| `tradeledger_trade_psych_v1` | `src/utils/psychologyAnalytics.ts` | Trade-linked 3-phase `TradePsychologyRecord[]` assessments |
| `tradeledger_psych_reviews_v1` | `src/utils/psychologyAnalytics.ts` | Daily/weekly/monthly `PsychologyReviewNote[]` summaries |
| `tradeledger_psych_draft_v1` | `src/components/psychology/PsychologyEntryDrawer.tsx` | Auto-saved unsent quick check-in form draft |

### Implications
- Clearing browser site data erases local journal entries unless exported beforehand (use **Export CSV** in Trade History / Reports and **Backup JSON** in Psychology Journal).
- Data does not sync across different browsers or devices.
- Future production multi-device sync should migrate both `localStorage` journal collections and `billing-db.json` into a hosted relational database (e.g., PostgreSQL with Drizzle/Prisma) keyed by authenticated user ID.
