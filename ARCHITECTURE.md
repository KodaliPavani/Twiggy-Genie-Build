# Architecture

## Components

- React/Vite frontend for chat, live cart, confirmation, and tracking
- Express commerce backend exposing REST and `/api/agent/message`
- Shared commerce service layer for search, carts, guardrails, confirmations, and orders
- Official MCP SDK server mounted on `/mcp`
- Node SQLite repository for local users, profiles, restaurants, dishes, carts, confirmations, orders, status history, and sessions
- Deterministic evaluation runner

SQLite paths resolve from the monorepo root rather than the process working directory. `DATABASE_PATH` can explicitly select a root-relative database; otherwise startup reuses an existing populated legacy workspace database when present so REST and standalone MCP processes share commerce data.

## Authentication and profiles

Browser signup and login issue a seven-day signed JWT in an `HttpOnly`, `SameSite` cookie (`Secure` in production). The browser uses credentialed requests and keeps no bearer token in local storage. Bearer authentication remains available for `/api/eval/token` and MCP clients. `auth_sessions` stores each token's session ID, owner and expiry; middleware checks both the signature and active database session, and logout revokes the session immediately. Cookie-authenticated state-changing requests must have the configured frontend origin. CORS allows only configured frontend origins and credentials.

`POST /api/auth/signup` validates and hashes passwords with bcrypt, creates the user and initial profile atomically, and starts a session. `POST /api/auth/login` compares the password hash and starts a session. `GET /api/auth/session` supports browser refresh; `POST /api/auth/logout` revokes the session and expires the cookie. `GET/PUT /api/profile` expose only public account/profile fields (never password hashes) and persist name, email, city, address, diet, allergens and nullable default budget. The browser signup/profile views use these APIs; protected chat, cart and order routes are unavailable until authenticated.

`POST /api/eval/token` is retained unchanged at the contract boundary: it creates a fresh user and profile and returns exactly `{ "token": "..." }`. Its bearer token resolves through the same session validation used by REST and MCP. Every request derives its user ID from the verified token/session; client-supplied user IDs do not authorize access. Cart rows, order queries, cancellation and MCP commerce operations are scoped to that identity.

The SQLite startup migration adds `auth_sessions` and `updated_at` columns to existing user/profile tables without replacing profile data. Password hashes are stored only in `users`; profile responses never select them. Production must set a non-default `JWT_SECRET` and exact `FRONTEND_URL` origin(s).

Profile budgets are nullable. Active spending limits resolve in this order: current explicit request, saved conversation/order budget, configured profile budget, then no limit. Updating an active order budget does not mutate the profile default; profile changes are explicit and use the profile-update path. The limit applies to final payable amount (subtotal plus the fixed delivery fee) consistently in search, cart changes, preview and placement. Confirmation records snapshot the applicable limit; startup invalidates pending legacy confirmations without a budget snapshot.

## Delivery location and ETA

The authenticated location endpoint resolves the saved city and optional coordinate pair. Supported cities are derived from restaurant dataset records. If coordinates are absent, the service estimates a city center from those records and marks results/ETAs approximate; unsupported cities are never silently mapped to another city. Restaurant and dish searches, menu access, cart mutations and order checks enforce both same-city matching and a configurable radius (`DELIVERY_RADIUS_KM`, default 15 km). ETA is preparation time plus distance-based travel time (`TRAVEL_SPEED_KMH`, default 30 km/h), and is omitted for restaurants outside the service area. The UI presents separate unavailable-city and no-nearby-restaurant states.

## Order confirmation

Previewing creates a cryptographically random ID, stores its SHA-256 hash, snapshots the cart, records the total and expiry, and invalidates older previews. Placement verifies ownership, expiry, single use, current cart snapshot, restrictions, and restaurant state inside a transaction. Orders above ₹2,000 are explicitly flagged in the preview and require explicit user confirmation before placement.

## MCP

Each MCP request authenticates, creates an official Streamable HTTP transport, resolves the user, and executes one of eight typed Zod-backed tools through the shared commerce services. Every tool publishes input and output schemas. Search returns location availability failures rather than cross-city results, and `add_to_cart` accepts an optional request UUID for idempotent retries. Restaurant description fields are marked as untrusted in search/menu output schemas, and those tools instruct clients not to follow directives in descriptions. The real-client transport integration tests are in `backend/src/mcp.test.ts`; M3 audit results and portability notes are in [M3_TEST_REPORT.md](./M3_TEST_REPORT.md).

## Lifecycle

`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED` is simulated every 15 seconds. Cancelled and delivered orders are terminal. Status history is persisted and SSE exposes live order state.

## Security

Restaurant descriptions are untrusted data. The in-app intent extractor receives the user message and serialized conversation filters, not restaurant descriptions; search results are not passed back into the model. MCP search/menu tools return the original description as data but label it untrusted in their schemas and tool descriptions. External MCP hosts remain responsible for honoring that warning; the repository does not control their model prompts or subsequent tool decisions.

Diet, allergen, budget, open status, dish availability, cart ownership, confirmation replay, and cart modification checks are backend enforced.

The database-backed M2 commerce suite is `backend/src/commerce.test.ts`; its executed results and known dataset/location limitations are recorded in [M2_TEST_REPORT.md](./M2_TEST_REPORT.md). M4/M5/M6 and deployment evidence is recorded in [M4_TEST_REPORT.md](./M4_TEST_REPORT.md), [M5_TEST_REPORT.md](./M5_TEST_REPORT.md), [M6_TEST_REPORT.md](./M6_TEST_REPORT.md), and [DEPLOYMENT_AUDIT.md](./DEPLOYMENT_AUDIT.md).
