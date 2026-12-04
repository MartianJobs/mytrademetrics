# Contributing to MyTradeMetrics

Thank you for contributing to **MyTradeMetrics**! Please review these guidelines before opening an issue or pull request.

## Development Workflow

1. **Fork & Branch:** Create a feature or fix branch from `main` (for example, `feat/mt5-parser-edge-case` or `fix/billing-expiry`).
2. **Environment Setup:**
   - Use Node.js `>=22.18.0`.
   - Copy `.env.example` to `.env` (`cp .env.example .env`).
   - Run `npm install` and start the dev server with `npm run dev`.
3. **Code Standards:**
   - Write TypeScript for all frontend (`src/`) and backend (`server/`, `server.ts`) modules.
   - Keep `server.ts` and `server/billing/*` compatible with Node 22 native TypeScript execution (explicit `.ts` extensions on relative imports and `import type` for type-only imports).
   - Use Tailwind CSS utilities via `src/index.css` rather than separate CSS files or inline style hacks.
   - Never hardcode secrets, admin passcodes, API keys, or real wallet addresses.
   - Keep all billing workflows explicitly in **Sandbox Mode** (`DEMO PAYMENT — NO REAL CRYPTO TRANSFER`) unless implementing an audited, explicitly authorized payment integration.

## Verification Checklist Before Submitting a PR

Run all checks locally and ensure they pass without warnings or regressions:

```bash
npm run lint
npm test
npm run build
```

Also verify:
- `.gitignore` excludes `.env`, `node_modules/`, `dist/`, `.data/`, and temporary test artifacts.
- Tests never mutate the local `.data/billing-db.json` file (use isolated temp directories via `BILLING_DATA_DIR`).
- Any UI or API changes update the corresponding documentation in `README.md` or `docs/`.

## Reporting Bugs or Suggesting Features

Open a GitHub Issue with:
- Clear reproduction steps or feature motivation.
- Expected vs. actual behavior.
- Node.js version, browser, and relevant non-sensitive console/server logs.
