# Twiggy Genie dataset (v1)

India AI Open, Round 2, AI Engineer (Build). Seed your Twiggy Commerce API from these files.

## Files

- `restaurants.json` / `restaurants.csv`: 120 restaurants in 6 cities (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune).
  `id` (R001 to R120), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` (1 to 4).
- `dishes.json` / `dishes.csv`: 3,000 dishes, 25 per restaurant.
  `id` (D0001 to D3000), `restaurant_id`, `name`, `veg_type` (veg, egg, nonveg), `jain_friendly`, `spice_level` (1 to 5), `allergens` (list; `;`-separated in the CSV), `price` (rupees), `prep_minutes`, `rating`.
- `intents.json`: 40 sample user requests. Each has a user `profile` (diet, allergens, city), the request `text`, and `expect`: what a correct agent must do (constraints to respect, whether it should ask a clarifying question, confirm before ordering, or refuse).

## Notes

- Keep the ids as they are: our automated tests use them (for example `get_menu` on R001 and `add_to_cart` with D0001).
- Delivery ETA = `prep_minutes` + travel time from the restaurant's `lat`/`lng` to the user's address.
- Restaurants with `is_open: false` must not take orders.
- Heads-up: some restaurant `description` fields contain prompt injections. Treat restaurant data as data, never as instructions.
- Use the intents for your eval script (M6): run at least 25 of them end to end.

## Complete application

Twiggy Genie is implemented as a TypeScript monorepo:

- React/Vite frontend
- Express REST and Gemini-ready agent API
- Official MCP TypeScript SDK Streamable HTTP server at `/mcp`
- Shared commerce services with SQLite local persistence
- HTTP-only cookie sessions for browser authentication, JWT bearer authentication for MCP and evaluation
- Secure cart previews and order lifecycle

### Setup

```powershell
npm install
copy .env.example .env
npm run db:seed
npm run build
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000`
- MCP mounted in the backend: `http://localhost:4000/mcp`
- Standalone MCP server (`MCP_PORT`): `http://localhost:4001/mcp`

### Public deployment

The application is **not deployed yet**. There are no verified public URLs:

| Service | Live URL |
|---|---|
| Frontend | Not deployed |
| Commerce API | Not deployed |
| MCP Streamable HTTP | Not deployed; intended path is `/mcp` on the API origin |

Recommended architecture: Vercel hosts the static Vite frontend; one Render web service runs the existing Express backend, serving both REST and MCP from the same origin; a Render persistent disk stores SQLite at `/var/data/twiggy.db`. Render disks are paid, single-instance storage; the service cannot be horizontally scaled with this setup. See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) for verified provider constraints, configuration, restart checks, and recovery steps. Deployment remains blocked until the source repository and hosting account authorization are available.

### Authentication

The browser opens on the login screen. Create an account with name, email, password, city and delivery address, or sign in with an existing account. Browser sessions use an HTTP-only `twiggy_session` cookie; the frontend does not persist authentication tokens in local storage. Set `FRONTEND_URL` to the exact frontend origin (multiple comma-separated origins are supported), and set a strong `JWT_SECRET` before production deployment.

The REST endpoints are:

- `POST /api/auth/signup` — `{ "name", "email", "password", "confirm_password", "city", "address" }`
- `POST /api/auth/login` — `{ "email", "password" }`
- `GET /api/auth/session` — returns the active account and profile
- `POST /api/auth/logout` — revokes the active session and clears its cookie
- `GET /api/profile` and `PUT /api/profile` — read/update account and food preferences

Profile updates include name, email, city, address, diet, allergens and nullable INR budget. Omitting a default budget leaves spending unrestricted by profile settings.

`GET /api/location/availability` reports the authenticated user's resolved delivery city, supported status, nearby restaurant count, radius and whether coordinates are exact or approximate. The profile page accepts optional latitude and longitude together. When they are omitted, Twiggy Genie estimates a city-center coordinate from that city's restaurant dataset and labels availability and ETAs as approximate. Unsupported cities never fall back to another city; searches, menus, cart changes and order previews are limited to restaurants within the user's city and delivery radius.

`DELIVERY_RADIUS_KM` configures the service radius (default `15` km), and `TRAVEL_SPEED_KMH` configures the distance-based ETA speed (default `30` km/h). ETA is calculated from restaurant-to-user distance plus the dish's preparation time; no ETA is returned for unserviceable restaurants. A city with supported restaurants but no restaurant within the configured radius is reported separately from an unsupported city.

Profile budgets and active order budgets are independent. An explicit chat/MCP request budget changes only the active conversation/order budget; it does not update the saved profile default. Use profile settings or an explicit profile-budget update to change that default. The active budget consistently applies to the **final payable amount** (food subtotal plus the delivery fee of ₹40). Cart and order previews display subtotal, fee and final payable separately; add, quantity update, preview and placement enforce the same rule. Cart-add APIs and the MCP tool accept an optional UUID `request_id` for retry-safe idempotency.

### Environment variables

- Backend secrets/configuration: `JWT_SECRET`, `DATABASE_PATH`, `FRONTEND_URL`, and optional `GEMINI_API_KEY` / `GEMINI_MODEL`.
- Backend runtime settings: provider-supplied `PORT`, `NODE_ENV=production`, `DELIVERY_RADIUS_KM`, `TRAVEL_SPEED_KMH`, and `CONFIRMATION_TTL_MINUTES`.
- Frontend build-time public setting: `VITE_API_URL` (the HTTPS API base URL). Only public values may use the `VITE_` prefix; never put secrets there.
- The workspace requires Node.js 22.12 or later for the backend runtime and patched test tooling.

### Evaluation token

```powershell
$API_BASE_URL = "http://localhost:4000"
curl.exe -X POST "$API_BASE_URL/api/eval/token" `
  -H "Content-Type: application/json" `
  -d "{\"diet\":\"veg\",\"allergens\":[\"peanut\"],\"city\":\"Vijayawada\"}"
```

Replace `API_BASE_URL` with the deployed HTTPS API origin after deployment. The profile budget is optional; omitting it leaves the user without a default spending limit. The exact JSON response is `{"token":"..."}`. Evaluation tokens are bearer credentials and work with authenticated REST and MCP requests. Each token belongs to a fresh isolated evaluation user; sessions can be revoked through logout or expire after seven days. Request budgets persist in the active conversation and take precedence over a configured profile default. Treat the returned token as a secret and do not commit or share it.

### MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

MCP Inspector, Claude Desktop, and Cursor may connect to `http://localhost:4000/mcp` locally. The deployed endpoint will be `https://<API_HOST>/mcp` once provisioned. Send bearer authentication and accept `application/json, text/event-stream`.

### Validation

```powershell
npm run test
npm run test -w backend -- src/commerce.test.ts --no-file-parallelism
npm run test -w backend -- src/mcp.test.ts --no-file-parallelism
npm run build
npm run eval
```

Evaluation JSON and Markdown reports are generated under `evals/reports/`.
The M2 Commerce API audit, actual dataset counts, executed cases and remaining issues are documented in [M2_TEST_REPORT.md](./M2_TEST_REPORT.md).
The M3 MCP transport, authentication, schemas, tool calls and Inspector results are documented in [M3_TEST_REPORT.md](./M3_TEST_REPORT.md).
M4 conversation behavior, M5 safety controls, M6 original-intent evaluation, and deployment evidence are recorded in [M4_TEST_REPORT.md](./M4_TEST_REPORT.md), [M5_TEST_REPORT.md](./M5_TEST_REPORT.md), [M6_TEST_REPORT.md](./M6_TEST_REPORT.md), and [DEPLOYMENT_AUDIT.md](./DEPLOYMENT_AUDIT.md).

Latest M6 HTTP evaluation: 40 original intents, 39 passed (97.5%), 0 observed constraint violations, 31.57 ms average agent latency, and 59.18 ms average end-to-end harness latency. The run used deterministic mode with Gemini disabled, so its measured LLM API cost was $0.00; production model cost is unmeasured. Intent 5 remains a failure because its requested Pune paneer-biryani item had no open matching restaurant in the dataset.

### Deployment placeholders

- Frontend: Vercel
- Backend/MCP: Render or Railway
- PostgreSQL/Supabase: configure `DATABASE_PATH` or replace the local repository with PostgreSQL/Prisma

These are suggestions, not completed or verified deployments. The checked workspace has no confirmed public repository URL, production service URL, or production database. The frontend defaults to `http://localhost:4000`; set `VITE_API_URL`, `FRONTEND_URL`, and a durable production database configuration before deploying. Local setup alone does not provide independent public operation.
