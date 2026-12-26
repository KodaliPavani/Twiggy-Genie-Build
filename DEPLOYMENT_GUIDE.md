# Twiggy Genie Deployment Guide

## Status

This is the recommended deployment plan, **not a completed deployment**. No live URLs exist yet. The workspace has no Git remote, cloud-provider credentials, or deployment account authorization. Do not enter real secrets in this file or commit them.

## Recommended architecture

- **Frontend:** Vercel static Vite deployment from the monorepo.
- **Commerce API and MCP:** one Render web service running the existing Express backend. The backend mounts REST and Streamable HTTP MCP at the same origin; the public MCP endpoint will be `<API_BASE_URL>/mcp`.
- **Database:** SQLite at `/var/data/twiggy.db` on a Render persistent disk attached to that one backend service. The standalone MCP process is not started in production; this ensures the REST API and MCP use the same in-process service and database.

This keeps the existing architecture and avoids a database-engine migration. Render documents that a service filesystem is ephemeral without a disk; a persistent disk preserves only files under its mount path, is available to one service instance, and requires a paid web-service plan. A disk-backed service cannot be horizontally scaled and has brief downtime during deploys. Therefore this SQLite arrangement is suitable only as a **single-instance** deployment with the disk mounted and `DATABASE_PATH` set correctly; it is not a highly available or horizontally scalable database.

References: [Render persistent disks](https://render.com/docs/disks), [Render web services](https://render.com/docs/web-services), and [Vercel Vite deployments](https://vercel.com/docs/frameworks/frontend/vite). Vercel documents that `VITE_` variables are included in browser builds; use that prefix only for public configuration such as the API URL, never for keys or tokens.

## Prerequisites

1. Provide the canonical GitHub repository URL containing this workspace, or publish this checkout to a repository you control. The current folder has no `.git` metadata or remote, so a provider cannot deploy this local state automatically.
2. Connect that repository to Render and Vercel using their official account authorization flows. Do not send access tokens, passwords, database credentials, or API keys in chat.
3. Approve a paid Render plan with a persistent disk. Render's free filesystem is ephemeral and cannot satisfy the database-persistence requirement.
4. Choose a stable frontend origin. The provider-generated Vercel HTTPS URL is sufficient; a custom domain is optional.
5. Optionally add a Gemini API key as a **Render secret** if model enrichment is desired. Without it, the deterministic agent path remains available.

The root `package.json` declares Node.js `>=22.12.0`; this supports the backend's `node:sqlite` dependency and the patched Vitest toolchain.

## Render backend and MCP service

Create one **Web Service** from the repository root, using a single instance and a region supported by the account:

| Setting | Value |
|---|---|
| Root directory | Repository root |
| Build command | `npm ci && npm run build` |
| Start command | `npm run db:seed && npm run start --workspace backend` |
| Health check path | `/api/health` |
| Persistent disk mount | `/var/data` |
| Disk file | `/var/data/twiggy.db` |
| Instance count | 1 |

The start command seeds the bundled dataset transactionally before serving traffic. The seed uses upserts: it preserves restaurant/dish identifiers and does not delete user, cart, or order records. Verify the resulting counts and ID ranges after first startup.

Set these Render environment variables in the service dashboard:

| Variable | Value / handling |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_PATH` | `/var/data/twiggy.db` |
| `FRONTEND_URL` | Exact deployed frontend origin, e.g. `https://<project>.vercel.app` |
| `JWT_SECRET` | Secret generated locally; at least 32 characters; store only as a provider secret |
| `DELIVERY_RADIUS_KM` | `15` unless intentionally changed |
| `TRAVEL_SPEED_KMH` | `30` unless intentionally changed |
| `CONFIRMATION_TTL_MINUTES` | `10` unless intentionally changed |
| `GEMINI_API_KEY` | Optional provider secret; omit to use deterministic extraction |
| `GEMINI_MODEL` | Optional; defaults to `gemini-2.0-flash` |
| `PORT` | Leave to Render; the server binds to `0.0.0.0` and uses this value |

Do not set `MCP_PORT` for this arrangement. The API process already exposes MCP on `/mcp`; starting the standalone MCP service would create a second process and is unnecessary.

Generate a signing secret locally if required, and paste it directly into the provider's secret field (not into the repository or this chat):

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

The application returns JSON request logs to standard output only when `NODE_ENV=production`; these logs include method, status, and duration, not request bodies, cookies, or authorization headers.

## Vercel frontend

Create a Vercel project connected to the same repository:

| Setting | Value |
|---|---|
| Root directory | Repository root |
| Install command | `npm ci` |
| Build command | `npm run build --workspace frontend` |
| Output directory | `frontend/dist` |
| Environment variable | `VITE_API_URL=https://<render-service>.onrender.com` |

`VITE_API_URL` is public browser configuration. Do not put `JWT_SECRET`, `GEMINI_API_KEY`, database credentials, or bearer tokens in any `VITE_` variable. Redeploy the frontend after changing its environment variables.

The production backend sets the session cookie to `HttpOnly`, `Secure`, and `SameSite=None`; configure `FRONTEND_URL` to the exact Vercel origin so credentialed CORS requests are allowed.

## First-deployment verification checklist

Do not call deployment complete until every applicable check is run against the public HTTPS URLs:

1. `GET <API_BASE_URL>/api/health` returns HTTP 200 and `{"ok":true}`.
2. Verify restaurant and dish counts are exactly 120 and 3,000, with IDs `R001`–`R120` and `D0001`–`D3000`.
3. Open the public frontend over HTTPS; register a new user, log in, update the profile, and reload to verify the secure session persists.
4. Search restaurants and dishes; add an eligible dish, inspect the cart, preview the order, confirm it, and track the persisted order.
5. Call `POST <API_BASE_URL>/api/eval/token` with a test profile and verify the response contains a token. Treat the token as a credential and do not paste it into logs or reports.
6. Connect MCP Inspector to `https://<API_BASE_URL>/mcp` using Streamable HTTP and the evaluation token as a Bearer token. Execute `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`; use a fresh evaluation identity and the returned confirmation/order identifiers.
7. Record a profile change and order, restart the Render service, then authenticate again and verify the database state remains. Also verify the dataset counts and MCP access after restart.
8. Confirm Render logs contain health/request activity and no credentials, request bodies, or bearer tokens.

## Seed, backup, and recovery

- Dataset seeding runs on each service start and is idempotent for the checked-in restaurant/dish IDs. It does not replace account or order tables.
- Before a schema or dataset change, stop the service and copy `/var/data/twiggy.db` to encrypted storage outside the service disk. Keep secrets in the provider secret manager.
- Render documents daily persistent-disk snapshots retained for seven days. A snapshot restore reverts the entire disk and loses changes made after that snapshot; check the target snapshot and obtain the data owner's approval before restoring.
- To restore a manual SQLite backup, stop the service, preserve a copy of the current file, replace `/var/data/twiggy.db` with the selected backup, verify file ownership/permissions, start the service, and check `/api/health`, dataset IDs/counts, login, profile, cart, orders, and MCP.
- If the app outgrows one instance or requires high availability, migrate the repository from SQLite to a managed PostgreSQL service before scaling. That migration is not implemented by this guide.

## Live deployment record

| Service | Public URL |
|---|---|
| Frontend | Not deployed |
| Commerce API | Not deployed |
| MCP | Not deployed; intended path is `/mcp` on the API origin |

Replace these entries only after the public endpoints have been deployed and the verification checklist has passed.
