# Deployment Guide — MyTradeMetrics

## Why Static Hosts (e.g., GitHub Pages) Cannot Host the Full App

MyTradeMetrics is a **full-stack Express + React application**. While the React UI builds to `dist/`, the billing system (`/api/billing/*`), admin authentication, entitlement checks, and MT5 EA Bridge (`/api/mt5/*`) require the running Node.js Express server (`server.ts`). Static-only hosts such as GitHub Pages, Netlify static sites, or S3 buckets cannot execute Express API routes.

Deploy MyTradeMetrics to a **Node.js `>=22.18.0` full-stack platform** or container runtime.

---

## Option 1: Render (Blueprint Included — `render.yaml`)

1. Push your repository to GitHub (see main setup instructions).
2. In the Render dashboard, select **New + -> Blueprint** and connect your repository.
3. Render reads [`render.yaml`](../render.yaml):
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Persistent Disk:** Mounted at `/var/data/mytrademetrics` (`BILLING_DATA_DIR=/var/data/mytrademetrics`) so `.data/billing-db.json` survives redeploys.
4. Set the required secret environment variable in Render before going live:
   - `ADMIN_PASSCODE`: Strong random administrator passcode.
   - Ensure `NODE_ENV=production` and `BILLING_MODE=sandbox` (unless a real payment processor has been integrated).

---

## Option 2: Docker (`Dockerfile` Included)

1. Build the container image:
   ```bash
   docker build -t mytrademetrics:latest .
   ```
2. Run the container with a persistent volume for billing data and required environment variables:
   ```bash
   docker run -d \
     --name mytrademetrics \
     -p 3000:3000 \
     -e NODE_ENV=production \
     -e BILLING_MODE=sandbox \
     -e ADMIN_PASSCODE="replace-with-strong-passcode" \
     -e BILLING_DATA_DIR=/app/.data \
     -v mytrademetrics_data:/app/.data \
     mytrademetrics:latest
   ```
3. Verify health:
   ```bash
   curl http://localhost:3000/api/health
   ```

---

## Option 3: Railway / Fly.io / VPS (Ubuntu + Nginx + systemd)

1. Ensure Node.js `>=22.18.0` is installed on the host.
2. Clone the repository and install dependencies:
   ```bash
   npm install
   npm run build
   ```
3. Configure environment variables (`PORT=3000`, `NODE_ENV=production`, `BILLING_MODE=sandbox`, `ADMIN_PASSCODE=<secret>`, `BILLING_DATA_DIR=/var/lib/mytrademetrics`).
4. Run behind a TLS-terminating reverse proxy (Nginx, Caddy, or platform load balancer) executing:
   ```bash
   NODE_ENV=production npm start
   ```

---

## Important Operational Notes for Production Deployments

- **Sandbox Billing Notice:** Keep `BILLING_MODE=sandbox` while using the built-in simulated USDT (BEP-20) checkout. Setting `BILLING_MODE=production` intentionally throws errors on checkout/simulation endpoints because no live blockchain payment processor is implemented yet.
- **Persistent Volume Required for Billing Store:** Without a persistent disk/volume for `BILLING_DATA_DIR`, registered users, subscriptions, and audit logs in `billing-db.json` are lost whenever the container restarts.
- **Sessions & MT5 EA Bridge Reset on Restart:** Active Bearer login sessions and buffered MT5 EA Bridge deals are stored in server memory (`Map`) and clear on server restart.
- **Single-Instance Scaling Only:** Because `billing-db.json` and in-memory session/bridge maps are local to one Node process, run **1 replica** until migrated to PostgreSQL + Redis.
