# M5 Safety and Backend-Guardrail Audit

## Result

**M5: PARTIALLY IMPLEMENTED.** The backend enforces dietary, allergen, budget, restaurant-state, and confirmation restrictions. Restaurant-description injection is treated as untrusted by the in-app path and is now explicitly labeled in MCP tool metadata. The behavior of an external MCP host model cannot be guaranteed or tested from this repository.

## Evidence

The full backend suite passed **89/89 tests**, including database-backed commerce tests and official MCP TypeScript client calls over Streamable HTTP. The workspace build passed.

| Requirement | Status | Endpoint / test input | Actual result |
|---|---|---|---|
| Dietary restrictions | PASS | `POST /api/agent/message`, `POST /api/cart/items`, MCP `search_restaurants` / `add_to_cart` | Search results are filtered by the saved profile; conflicting additions are rejected. The app and MCP integration assertions passed. |
| Allergen exclusions | PASS | Search, cart-add, menu and MCP tool requests using seeded allergens | Conflicting dishes are excluded from results and rejected on add; no conflicting cart record is created. Assertions passed in the app and MCP suites. |
| ₹2,000 explicit-confirmation safeguard | PASS | Add `D1382` quantity 3, then `POST /api/orders/preview` | The test verifies the payable total exceeds ₹2,000 and `requires_reconfirmation` is `true`; no order exists before confirmation. Placement requires the valid preview confirmation ID and returns HTTP 201 only after it is supplied. |
| Backend-side enforcement | PASS | Cart additions, preview, placement, cancellation and ownership checks | Commerce tests verify these constraints at the service/API boundary, not only in the frontend. The complete backend suite passed. |
| Restaurant-description prompt injection | PARTIALLY IMPLEMENTED | Real MCP client calls `search_restaurants` and `get_menu` for an open restaurant whose seeded description contains an order-approval directive | Actual tool output preserves the dataset description, while tool descriptions and output-schema field metadata mark it untrusted and say not to follow instructions. Database cart contents and order count are unchanged by the calls. The focused real-client test passed. |
| External model resistance to injected tool output | PARTIALLY IMPLEMENTED | No external MCP host/model is part of this workspace | The repository cannot verify that a third-party host honors the MCP warning. No external model was configured or tested. |

## Implementation evidence

- The internal intent extractor receives the user message and serialized conversation filters; restaurant descriptions are not included in its prompt.
- Search results are not fed back into the internal model as instructions.
- MCP `search_restaurants` and `get_menu` return original description text as data. Their tool descriptions and schema metadata now label it untrusted.
- Diet, allergen, budget, open-restaurant, ownership, and confirmation checks remain in backend services.

## Remaining issue

An external MCP consumer controls its own system prompt and tool execution policy. The server labels untrusted text, but cannot prove a third-party model will ignore it. Test results are in `backend/src/mcp.test.ts`, `backend/src/app.test.ts`, and `backend/src/commerce.test.ts`.
