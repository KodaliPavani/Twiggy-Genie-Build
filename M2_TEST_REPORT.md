# M2 Commerce API Audit Report

## Result summary

- **M2 completion: 95% (engineering assessment).** All 15 dedicated database-backed tests pass. The remaining gap is address geocoding/road routing: when exact profile coordinates are absent, location is estimated from the city's restaurant data and explicitly marked approximate.
- **Failing automated tests: none.**
- **Dataset:** 120 restaurants and 3,000 dishes; every expected ID is present once, every dish references a restaurant, and every source dataset field matches its database value.
- **Validation:** dedicated M2 suite 15/15; complete backend suite 84/84; root build (backend, MCP, frontend) passed.
- **Live MCP smoke test:** standalone MCP process accepted an evaluation bearer token and returned a Bengaluru restaurant search result over `/mcp`.

The 95% is an implementation assessment, not a test pass ratio. Tests confirm the calculation using exact coordinates; the app does not geocode a street address into exact coordinates or use road/traffic routing.

## API surface inspected

| API | Access | Audit coverage |
|---|---|---|
| `GET /api/restaurants`, `GET /api/restaurants/:id`, `GET /api/restaurants/:id/menu` | Public read | City/cuisine/rating/open filtering; closed menu visibility |
| `GET /api/dishes`, `GET /api/dishes/:id` | Public read | Diet, Jain, price, spice filters and seeded record lookup |
| `POST /api/agent/message` | Authenticated | Natural-language dish specificity, profile restrictions, budget, allergens and location |
| `GET /api/location/availability` | Authenticated | Unsupported city and no-nearby status |
| `GET /api/cart`, `POST /api/cart/items`, `PUT /api/cart/items/:id`, `DELETE /api/cart/items/:id`, `DELETE /api/cart` | Authenticated | Ownership, open venues, quantities, totals and budget rejection |
| `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `GET /api/orders/:id/events` | Authenticated | Confirmation, ownership, totals, closed-venue safeguards and lifecycle |
| `POST /api/eval/token` | Public token issuance | Fresh evaluation identity and bearer-token compatibility |
| `POST /mcp` | Evaluation/session bearer token | MCP tool discovery and commerce search |

## Test results

| Requirement | Endpoint / input | Expected | Actual | Result |
|---|---|---|---|---|
| Seed counts, IDs, uniqueness, references and source fields | SQLite restaurant/dish tables compared to `dataset/restaurants.json` and `dataset/dishes.json` | 120 restaurants `R001`–`R120`; 3,000 dishes `D0001`–`D3000`; no duplicate/orphan IDs; all source fields preserved | Exactly 120 and 3,000; all IDs unique and complete; 0 orphan dishes; all dataset fields matched | PASS |
| Restaurant city search and open filtering | `GET /api/restaurants?city=Bengaluru` | Match Bengaluru database rows and exclude closed restaurants | API rows matched the open Bengaluru database query; standalone smoke returned 18 restaurant records | PASS |
| Restaurant cuisine and rating | `GET /api/restaurants?city=Bengaluru&cuisine=<database cuisine>&min_rating=4.2` | IDs match the corresponding filtered SQL query | Exact record ID equality; every row met city, cuisine, rating and open conditions | PASS |
| Vegetarian dishes | `GET /api/dishes?vegetarian=true` | Return only actual `veg` records | Returned IDs matched all `veg` database rows | PASS |
| Non-vegetarian dishes | `GET /api/dishes?nonvegetarian=true` | Return only actual `nonveg` records | Returned IDs matched all `nonveg` database rows | PASS |
| Jain-friendly dishes | `GET /api/dishes?jain=true` | Return only Jain-friendly database records | Returned IDs matched the Jain-friendly SQL result | PASS |
| Price filter | `GET /api/dishes?max_price=299` | Each returned dish costs below ₹300 | Returned IDs matched the database query at `price <= 299` | PASS |
| Spice filter | `GET /api/dishes?spice_level=5` | Return only level-5 dishes | Returned IDs matched the database query | PASS |
| Exact natural-language dish terms | Agent messages “Show me paneer dishes”, “Show me chapathi”, “Show me roti” | Paneer results are relevant; chapathi/roti return matches or empty, never unrelated dishes | Paneer results all included “paneer”; no Pav Bhaji/Pani Puri/Gulab Jamun; chapathi and roti returned empty results. The dataset contains no matching chapathi/roti names. | PASS |
| Natural-language diet, price, spice and allergens | “Show me spicy vegetarian dishes under ₹300”; “Show me dishes without peanuts” | Respect profile/request constraints and exclude peanut allergens | Spicy results were vegetarian, spice level ≥4, and dish price plus delivery fee ≤₹300; peanut-free query returned nonempty results with no peanut allergen | PASS |
| ETA formula and consistency | Set profile coordinates to two restaurant locations; search, add, preview and place | `ceil(prep_minutes + Haversine_km / TRAVEL_SPEED_KMH * 60)`; ETA changes with coordinates and stays consistent through order | Formula matched at both exact coordinates; second location changed ETA; preview and placed order retained the same ETA | PASS |
| Unsupported city and radius | Evaluation profile in Vijayawada; then Bengaluru with coordinates `(0,0)` | Reject unsupported city without fallback; return no-nearby state outside radius | Vijayawada reported `unsupported_city` and agent returned no dishes; Bengaluru at `(0,0)` returned no serviceable dishes and `no_restaurants_nearby` | PASS |
| Closed restaurant behavior | Search closed venue, inspect menu, add its dish, preview, then attempt placement after closing venue | Closed venues excluded from orderable search and rejected by every order path; menu may remain inspectable | Closed venue absent from restaurant results; menu returned `is_open:false`; add, preview and place rejected; test restored the fixture's open state | PASS |
| Cart totals, duplicates and quantity changes | Add same dish twice, update quantity to 3, remove | Merge duplicate dish; subtotal, ₹40 delivery fee and payable total reflect persisted quantities | Duplicate additions became one line with quantity 2; updated totals matched SQL-backed cart; empty cart totals became zero | PASS |
| Rejected budget addition | Active budget ₹1; attempt to add a dish; compare cart before/after | Reject before mutation | API returned 400; persisted cart items and subtotal were unchanged | PASS |
| Order lifecycle and invalid transitions | Place order, advance lifecycle, inspect `orders` and `order_status_history` | Persist `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`; reject invalid status/cancel transitions | Database status and ordered history matched all five states; unknown state rejected; invalid cancellation returned 409 | PASS |

## Simulator and MCP verification

The backend simulator advances active orders every 15 seconds through the shared `advanceOrder` service. A live timer run in this audit observed and persisted all five lifecycle states in order. The dedicated test also advanced a real SQLite-backed order and verified its status-history rows.

The standalone MCP workspace was started on its configured port. `POST /api/eval/token` produced a fresh evaluation bearer token; authenticated `POST /mcp` `tools/call` for `search_restaurants` returned Bengaluru restaurant results. This verifies the token authorization path and that the standalone MCP process can read the populated shared store.

## Changes made during the audit

- Made natural-language paneer, chapathi and roti terms precise; empty results are returned when the dataset has no matching dish.
- Filtered closed venues from user-facing restaurant search and hardened order paths against closed restaurants.
- Rejected invalid order lifecycle transitions instead of mapping unknown states to a valid state; preserved status-history ordering.
- Added API validation for order confirmation IDs and explicit simulator error logging.
- Added `backend/src/commerce.test.ts` with 15 SQLite/API-backed test cases.
- Made SQLite resolution independent of workspace working directory, honored root-relative `DATABASE_PATH`, and preferred an existing populated legacy store so REST and standalone MCP share data.

## Remaining issues

1. **Address-to-coordinate resolution is approximate without supplied coordinates.** The app derives a city-center estimate from dataset restaurant coordinates and labels the result approximate. Exact address geocoding was not available or tested.
2. **ETA is not road/traffic routing.** It uses straight-line Haversine distance and configured average speed; results are deterministic estimates, not navigation-grade arrival times.
3. **Seed upsert does not delete unrelated stale rows.** The audited database is exact today, but an older database containing extra IDs would require an explicit cleanup/migration to make seeding prune those rows.
4. **Chapathi/roti are absent from this dataset.** The search API correctly returns empty results rather than unrelated dishes; adding those menu items requires dataset changes.

## Failing tests

None. Final commands and actual results:

```text
npm run test -w backend -- src/commerce.test.ts --no-file-parallelism
15 tests passed

npm run test -w backend -- --no-file-parallelism
84 tests passed

npm run build
backend, MCP and frontend builds passed
```
