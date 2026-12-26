# Engineering and Deployment Audit

## Result

**Production deployment readiness: NOT IMPLEMENTED.** Local development services respond, but there is no verified public repository URL, deployed frontend/backend/MCP endpoint, or production database configuration in the checked workspace.

## Findings

| Requirement | Status | Evidence and actual result |
|---|---|---|
| Public GitHub repository | NOT IMPLEMENTED | `git rev-parse --show-toplevel` reports that this workspace is not a Git repository; there is no configured remote or repository URL in the project files. Public search finds similarly named repositories, but none could be reliably matched to this checkout, so identity is unverified. |
| Public frontend deployment | NOT IMPLEMENTED | No Vercel/Netlify deployment manifest or public URL was found. The local Vite server on port 5173 returned HTTP 200 with the application HTML. This is local development evidence only. |
| Public backend deployment | NOT IMPLEMENTED | No Render/Railway/Fly deployment manifest or public URL was found. The local backend `/api/health` returned `{"ok":true}` on port 4000. |
| Public MCP endpoint | NOT IMPLEMENTED | No public MCP URL was configured or supplied. Local `/mcp` on ports 4000 and 4001 responded HTTP 401 without a bearer token, confirming the local routes are mounted and authentication is required; this does not establish a public deployment. |
| Production database | NOT IMPLEMENTED | `.env.example` selects `DATABASE_PATH=./data/twiggy.db`; runtime persistence is SQLite. No production PostgreSQL/Supabase URL or provisioning/migration configuration exists. |
| Deployment instructions | PARTIALLY IMPLEMENTED | README setup steps cover local install, seed, build, and development. Vercel, Render/Railway, and PostgreSQL/Supabase are named as placeholders, not executable or verified deployment instructions. |
| Independent operation without localhost | NOT IMPLEMENTED | The frontend defaults to `http://localhost:4000`. `VITE_API_URL`, `FRONTEND_URL`, and `DATABASE_PATH` are configurable, but no production values/build pipeline are present or verified. |
| Local reproducibility | PASS | `npm run db:seed` seeded an isolated DB with 120 restaurants and 3,000 dishes; `npm run build` succeeded for backend, MCP server, and frontend. `npm run test` passed 89/89 backend tests. |

## Local checks performed

- `GET http://127.0.0.1:4000/api/health` → HTTP 200, `{"ok":true}`.
- `GET http://127.0.0.1:4001/api/health` → HTTP 200, `{"ok":true}`.
- Unauthenticated requests to `/mcp` on ports 4000 and 4001 → HTTP 401, as expected.
- `GET http://127.0.0.1:5173/` → HTTP 200 and Vite application HTML.
- Workspace root has no `.git` metadata, no confirmed remote URL, and no deployment manifest for the named providers.

## Readiness assessment

Core local M1–M5 behavior has passing backend tests and the M6 deterministic intent evaluation measured 39/40. The application is **not challenge-ready as a public independent deployment** until the canonical repository and production URLs are identified, frontend/backend/MCP are deployed, `VITE_API_URL` and allowed origins are configured, and durable production persistence is provided. No claims about public availability or production database behavior are made.
