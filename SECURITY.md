# Security Policy — MyTradeMetrics

## Supported Scope

This repository contains the **MyTradeMetrics** web application and Express API server. Please review the current operational boundaries before deploying publicly:

- **Billing Mode (`sandbox`):** Subscription checkout is a **sandbox simulation** (`USDT — BNB Smart Chain (BEP-20)`, `DEMO PAYMENT — NO REAL CRYPTO TRANSFER`). No real cryptocurrency addresses, private keys, or blockchain transactions are handled.
- **Data Storage:** Trading journal records are stored in browser `localStorage`; billing accounts and sandbox orders are stored in `.data/billing-db.json` on the server filesystem.

## Reporting a Vulnerability

If you discover a security vulnerability, **do not open a public GitHub Issue** with exploit details. Instead:

1. Contact the repository maintainer privately via GitHub Security Advisories (`Security -> Advisories -> Report a vulnerability`) or your organization's private security contact.
2. Include steps to reproduce, affected endpoints or components, and potential impact.
3. Allow reasonable time for triage and remediation before public disclosure.

## Deployment Security Checklist

Before deploying MyTradeMetrics to a public or shared environment:

1. **Set a Strong `ADMIN_PASSCODE`:** Configure `ADMIN_PASSCODE` in your hosting environment secrets. In `NODE_ENV=production`, first-run browser claiming is disabled and admin login fails securely (`503`) if `ADMIN_PASSCODE` is unset.
2. **Never Commit Secrets:** Verify `.env` and `.data/` remain excluded by `.gitignore`.
3. **Terminate TLS/HTTPS at the Edge:** Run behind HTTPS (Render, Cloudflare, Nginx, Caddy) so Bearer session tokens and login payloads are encrypted in transit. Express sets `trust proxy` (`1` hop), Helmet CSP/headers, and application-level rate limiting on auth, admin, and MT5 bridge token endpoints.
4. **Plan for Session & Persistence Boundaries:** Active login sessions and MT5 EA Bridge tokens/deals are stored in server memory and reset on server restart; billing data uses `.data/billing-db.json` (single-instance persistent disk required).
5. **Acknowledge Local-First Privacy Boundaries:** Do not store sensitive third-party broker master passwords anywhere in the app. The MT5 EA Bridge requires authenticated session ownership to provision read-only Bearer tokens and never asks for MT5 master credentials.
