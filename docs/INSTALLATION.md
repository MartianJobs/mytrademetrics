# Installation Guide — MyTradeMetrics

## Prerequisites

- **Node.js `>=22.18.0`** (verify with `node -v`; Node 22 native TypeScript strip-types is used by `npm start`)
- **npm `>=10`** (or **Bun `>=1.1`** if installing from `bun.lock`)
- **Git** (for cloning and version control)

## Local Setup Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/<GITHUB_USERNAME>/<REPO_NAME>.git
   cd <REPO_NAME>
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Create your local `.env` file:**
   ```bash
   cp .env.example .env
   ```
   Default values in `.env.example` work out of the box for local development:
   - `PORT=3000`
   - `NODE_ENV=development`
   - `BILLING_MODE=sandbox`
   - `ADMIN_PASSCODE=` (empty enables one-time first-run admin setup in the UI)

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   This starts `tsx server.ts`, mounting Vite middleware inside Express on `http://localhost:3000`.

5. **Verify the application:**
   - Health check: `curl http://localhost:3000/api/health` -> `{"ok":true,"service":"mytrademetrics-mt5-bridge"}`
   - Typecheck: `npm run lint`
   - Automated tests: `npm test`
   - Production bundle: `npm run build`

6. **Preview production mode locally:**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```
   Express serves the compiled frontend from `dist/` and handles all `/api/*` endpoints on port `3000`.

## Troubleshooting

- **`ERR_MODULE_NOT_FOUND` on `npm start`:** Verify Node.js is `>=22.18.0` (`node -v`). Older Node versions (e.g., Node 18 or 20) cannot execute `node server.ts` natively; either upgrade Node to 22+ or run `npx tsx server.ts`.
- **Port 3000 already in use:** Set `PORT=3001` in `.env` or prefix the command (`PORT=3001 npm run dev`).
- **Missing admin passcode after deployment:** If `ADMIN_PASSCODE` was left blank on a public server, set it in `.env` or hosting secrets and restart the server; `ADMIN_PASSCODE` overrides any claimed credential in `.data/billing-db.json`.
