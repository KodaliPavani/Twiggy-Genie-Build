# M3 MCP Server Audit Report

## Summary

- **MCP tools functionally verified: 8/8.**
- **Dedicated real-client tests: 4/4 passed.**
- **Complete backend suite: 88/88 passed.**
- **Build:** backend, MCP workspace, and frontend production builds passed.
- **Inspector:** official MCP Inspector v2.13.0 connected using Streamable HTTP and successfully executed `view_cart`, showing both the text result and structured output.
- **Cross-process persistence:** an evaluation token issued by REST authenticated to a separate standalone MCP process. MCP returned 18 Bengaluru restaurants; REST returned 18, and every MCP restaurant ID existed in REST results.
- **Remaining issue:** Inspector reports JSON Schema portability warnings for nullable output fields (`type: ["number","null"]`). These are valid JSON Schema and caused no errors with the official SDK client or Inspector, but clients restricted to narrower schema dialects may not handle them.

## Tool inventory and test results

| Tool | Input / action | Expected | Actual | Result |
|---|---|---|---|---|
| `search_restaurants` | Search restaurants; search paneer dishes with a vegetarian profile and saved peanut exclusion; request non-veg dishes | Return dataset records, apply profile restrictions, and not allow a tool diet argument to override a saved vegetarian profile | Returned open restaurant IDs present in SQLite; paneer results were paneer-named vegetarian dishes with no peanut allergen; requesting non-veg dishes returned an empty list | PASS |
| `get_menu` | Fetch the menu for an open restaurant and a closed restaurant at the user's exact coordinates | Return a profile-filtered menu; identify closed venues | Open menu contained vegetarian, peanut-safe dishes; closed menu returned `is_open:false` | PASS |
| `add_to_cart` | Add a valid dish; repeat with the same `request_id`; attempt allergen, non-veg, and closed-restaurant dishes | Add once for a repeated idempotency key; enforce profile restrictions and venue state | Same request ID left quantity at 1; allergen and non-veg additions returned MCP errors; closed restaurant addition returned “Restaurant is closed” | PASS |
| `view_cart` | Read carts for two evaluation users; invoke in Inspector | Each user sees only their own cart; return structured totals | User B initially saw an empty cart while A had one item; after B added the same dish, both carts remained independent. Inspector displayed `{items:[], subtotal:0, delivery_fee:0, total:0, estimated_delivery_time:null, estimated_delivery_time_approximate:false, is_deliverable:true}` for its fresh test user | PASS |
| `preview_order` | Preview a persisted cart | Return a fresh confirmation ID, cart amounts and expiry | Returned a non-empty confirmation ID, item snapshot, subtotal, ₹40 fee, final total, expiry time and `budget_applies_to:"final_payable"` | PASS |
| `place_order` | Call with missing, invalid and expired confirmation IDs; place with a valid ID; replay it | Reject missing/invalid/expired/reused IDs; accept a current preview only once | Missing args and invalid IDs returned MCP errors; expired ID returned an “expired” error; valid ID placed a database order in `PLACED`; replay returned “already been used” | PASS |
| `track_order` | Track the newly placed order from owner and second user | Owner receives order; another user cannot read it | Owner received `PLACED` order with items/history; other user received an MCP error for the same ID | PASS |
| `cancel_order` | Cancel the order as owner and as another user | Owner may cancel an eligible order; foreign order cancellation is rejected | Foreign cancellation returned an MCP error; owner cancellation returned `CANCELLED`, persisted with the correct user ID | PASS |

## Transport, authentication and schema checks

| Check | Actual result | Result |
|---|---|---|
| Streamable HTTP handshake at `/mcp` | Official `Client` plus `StreamableHTTPClientTransport` completed initialize, initialized notification, `tools/list`, and `tools/call`; Inspector negotiated protocol `2025-11-25` | PASS |
| Missing bearer token | Direct HTTP `POST /mcp` returned 401 | PASS |
| Invalid bearer token | Direct HTTP `POST /mcp` returned 401 | PASS |
| Evaluation token | `POST /api/eval/token` returned a fresh token; its profile was persisted and the same bearer token authenticated both REST and MCP | PASS |
| Typed contracts | `tools/list` returned exactly the eight required tool names. Every tool published an input schema and an output schema; client calls validated `structuredContent` against declared output schemas | PASS |
| Confirmation security | Tests exercised no confirmation field, invalid value, forced-expired value, one valid placement and replay of the consumed ID | PASS |
| Per-user ownership | Two separately tokenized evaluation users used separate cart views; foreign order tracking and cancellation were rejected | PASS |
| Dataset IDs | Returned restaurant/dish IDs were checked against actual SQLite records; standalone MCP IDs were compared with REST search results | PASS |
| REST/standalone MCP database | Separate processes on REST port 4000 and standalone MCP port 4011 returned 18 Bengaluru restaurants; all MCP IDs appeared in REST results | PASS |
| MCP Inspector | v2.13.0 connected to the standalone process through Streamable HTTP and executed `view_cart`; Inspector displayed its structured output | PASS |

## Implementation changes

- Added Zod output schemas to all eight MCP tools; kept tool handler arguments inferred from their input schemas rather than `any`.
- Added non-empty ID constraints to menu, dish, confirmation and order identifiers.
- Added `backend/src/mcp.test.ts`, which starts an actual HTTP server, requests evaluation tokens over REST, connects with the official MCP TypeScript client, and invokes tools through the Streamable HTTP transport.
- Updated README and architecture documentation with the MCP suite and report.

## Remaining issues

1. **Schema dialect portability:** MCP Inspector flags nullable output fields encoded as JSON Schema `type` arrays. Inspector reports warnings (not errors); official MCP SDK validation and tool execution pass. Some clients that accept only a narrower subset may reject or weaken these nullable constraints.
2. **Inspector authentication setup:** the application uses bearer tokens, while the Inspector UI does not directly attach the evaluation token through the tested server form. The Inspector verification used a local-only proxy that injected a fresh evaluation token in process memory; no token was sent to an external service.
3. **Standalone server port:** `mcp-server/src/index.ts` uses `MCP_PORT` (default 4001); the monorepo backend also mounts `/mcp` on its own API port. Both use the shared database resolver, verified across separate processes.

## Failing tests

None in the final run.

```text
npm run test -w backend -- src/mcp.test.ts --no-file-parallelism
4 tests passed

npm run test -w backend -- --no-file-parallelism
5 test files passed; 88 tests passed

npm run build
backend, MCP and frontend builds passed
```
