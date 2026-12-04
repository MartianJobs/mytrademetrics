# Features Reference — MyTradeMetrics

Every capability listed below reflects implemented code in this repository, along with its current persistence mechanism and prototype status.

## 1. Dashboard (`DashboardView`)
- **KPI Strip:** Net P&L, Win Rate (excluding breakevens from decisive ratio), Profit Factor, Average R-Multiple, Max Drawdown ($ and %), and Active Streak.
- **Interactive Equity Curve (`EquityCurveChart`):** Cumulative equity and daily P&L visualization across the scoped accounts.
- **Daily Loss Limit Monitor:** Compares daily realized P&L against combined `dailyMaxLoss` across scoped accounts.
- **Recent Executions & Behavioral Summary:** Quick jump into trade details and psychology status.

## 2. Trading Journal & Trade History (`TradeFormModal`, `TradeDetailDrawer`, `TradeHistoryView`)
- **Manual & Playbook Trade Logging:** Symbol, asset class (`Futures`, `Equities`, `Options`, `Forex`, `Crypto`), side (`Long` / `Short`), session (`NY Open`, `NY Midday`, `NY Close`, `London`, `Asia`), entry/exit/stop-loss/take-profit, quantity, multiplier, commission, swap, fees, grade (`A+`, `A`, `B`, `C`), mistake tags, notes, and lessons.
- **Strategy Hierarchy Attachment:** Assign `Main Strategy -> Category -> Setup -> Variant`, execution type (`Preset`, `Manual`, `Custom`), setup grade, and setup checklist completion.
- **ICT Context Support:** Optional `HTF Bias`, `Daily Bias`, `Market Structure` (`BOS`, `CHoCH`, `MSS`, `Consolidation`), `Dealing Range Zone` (`Discount`, `Premium`, `Equilibrium`), `Killzone`, `PD Arrays`, and Asian/London/NY range highs and lows.
- **CSV Export (`exportTradesToCSV`):** Exports filtered trade ledger with spreadsheet formula neutralization (`escapeCsvCell`).

## 3. Performance Analytics (`AnalyticsView`)
- **5-Level Cascading Filters:** Filter simultaneously by Main Strategy, Setup Category, Setup, Setup Variant, Execution Type, and Setup Grade.
- **Breakdown Tabs:** Main Strategy, Category, Setup, Variant, Execution Type, Setup Grade, Market Session, Asset Class, and ICT Zone / Structure / Killzone.
- **Statistical Views:** Long vs. Short split, Day-of-Week performance, R-Multiple histogram buckets (`<= -1.5R` to `> 2.5R`), and Trade-Linked Behavioral Analytics.

## 4. Trading Calendar (`TradingCalendarView`)
- Monthly grid displaying per-day net P&L, trade count, and win/loss styling.
- Click a day to log a new trade prefilled with that date or inspect/assess executions from that session.

## 5. Psychology Journal (`PsychologyJournalView`)
- **Overview & Filters:** Date-range and account-scoped behavioral KPIs (total entries, average emotional control, rule adherence, most frequent emotional state, most common behavioral mistake).
- **Quick Session Check-Ins (`PsychologyEntryDrawer`):** Log `Pre-Market`, `Intraday Check`, and `Post-Market` entries with auto-saved local draft recovery, 1–5 discipline/energy sliders, 4-point rule checkboxes, triggers, reflection, and action plan.
- **Trade-Linked 3-Phase Assessments (`TradePsychologyModal`):** Assess Pre-Trade mindset, Execution compliance, and Post-Trade reaction independently from P&L (`computePsychologyScores`), with transparent manual score overrides.
- **Periodic Behavioral Reviews (`PsychologyReviewsPanel`):** Daily, weekly, and monthly review notes with JSON backup export and restore.

## 6. Setup & Strategy Library (`SetupLibraryView`)
- Pre-populated playbook library covering **ICT**, **SMC**, **CRT**, **MSNR**, and **General Price Action**.
- Add custom strategies, categories, setups, checklists, and variants; toggle favorites; restore default library (`DEFAULT_STRATEGY_LIBRARY`).

## 7. MT5 Multi-Account Tracking & Statement Import (`MT5AccountsView`, `mt5Parser.ts`)
- **Multi-Account Scopes:** Manage `Live`, `Demo`, `Prop Challenge`, `Funded`, `Competition`, and `Backtesting` accounts with separate initial balance, equity, leverage, and daily max loss.
- **MT5 HTML Detailed Report Parser:** Handles UTF-16LE/BE BOMs and BOM-less UTF-16LE files; validates well-formedness (`DOMParser`), rejects PDF/PNG/ZIP spoofing, extracts account metadata, closed positions, deals fallback, and deposits/withdrawals/credits.
- **MT5 CSV & Broker PDF Parsers:** Supports comma/semicolon/tab-delimited CSVs and text extraction from broker PDF statements via `pdfjs-dist`.
- **Ticket Deduplication:** Prevents duplicate trade or balance transaction imports per `accountId`.
- **Read-Only MT5 EA Bridge (Prototype):** Generates Bearer tokens and downloadable `MyTradeMetrics_ReadOnly_Bridge.mq5` scripts; buffers balance/equity snapshots and closed deals in server memory (`bridgeRegistry`).

## 8. Reports (`ReportsView`)
- Filter by Workspace or single MT5 account, date range, symbol, session, setup, and grade.
- Displays cashflow reconciliation (`Initial Deposit`, `Total Deposits`, `Total Withdrawals`, `Ending Balance`, `Current Equity`), profitability & fees, and instrument/monthly tables.
- Print-ready styling (`window.print()`) and CSV summary download (`exportReportToCSV`).

## 9. Subscription Pricing, Sandbox Checkout & Billing (`PricingView`, `CryptoCheckoutView`, `BillingSubscriptionView`, `AdminBillingView`)
- **USD Tier Catalog:** `Free ($0)`, `Starter ($4.99/mo · $49.99/yr)`, `Pro ($11.99/mo · $119.99/yr, Recommended)`, `Elite ($24.99/mo · $249.99/yr)` with monthly/annual savings toggle and feature comparison table.
- **Trader Billing Accounts:** One-click Demo Session (`trader@mytrademetrics.sandbox`) or email/password registration & login.
- **Sandbox USDT (BEP-20) Checkout:** Generates simulated orders (`MTM-ORD-...`) with 30-minute expiry countdown and `TEST DEPOSIT ADDRESS — SANDBOX ONLY`. Simulates `pending`, `confirm` (`Active (Sandbox)`), `fail`, `expire`, and `cancel` transitions (`DEMO PAYMENT — NO REAL CRYPTO TRANSFER`).
- **Admin Billing Console:** Passcode-protected view of users, subscriptions, pending/failed orders, confirmed sandbox volume, audit logs, and manual subscription cancellation.
