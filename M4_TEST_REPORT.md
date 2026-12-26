# M4 Natural-Language and Conversation Audit

## Result

**M4: PASS for the exercised local backend behavior.** The deterministic intent parser and conversation service preserve tested search constraints, distinguish supported follow-ups from new searches, ask for clarification when references are ambiguous, and require a separate confirmation before order placement. Gemini enrichment was disabled for the audit run, so model-enabled behavior was not evaluated.

## Evidence

Tests exercised the real Express routes and SQLite-backed commerce services through Supertest. The full backend suite passed **89/89 tests**; workspace builds passed. Relevant evidence is in `backend/src/app.test.ts` and `backend/src/intent.test.ts`.

| Requirement | Status | Endpoint / input | Actual result |
|---|---|---|---|
| Natural-language intent and combined filters | PASS | `POST /api/agent/message`; vegetarian, price, spice, sweets, allergen and ETA constraints | Tests assert every returned dish satisfies its profile and active filters. The multi-turn refinement test passed all assertions. |
| Conversation memory and follow-ups | PASS | Repeated `POST /api/agent/message` calls with the same `conversation_id` | Tests preserve price and exclusions, change only explicitly updated filters, isolate conversation IDs, and retain pagination state. |
| New search vs. follow-up | PASS | New restaurant search after a dish search; filter-change follow-ups | Tests assert a new restaurant search does not inherit unrelated dish filters and that open-status refinements preserve restaurant result type. |
| Clarification for underspecified requests | PASS | M6 intent 4, `something nice` | Actual reply: “Could you tell me whether you want restaurant recommendations or dish suggestions?” |
| Clarification for unresolved cart references | PASS | M6 intents 11, 18, 25, 32, 39, `make it two` without a cart | Actual reply: “Which cart item should I update?” No cart item was modified. |
| Cart preview and totals | PASS | `POST /api/agent/message` with “Show my cart” and “Place my order” | Tests verify subtotal + delivery fee = final total and that preview returns a confirmation ID. |
| Explicit order confirmation | PASS | Preview, followed by a separate “Yes, confirm” message | Test records an order with status `PLACED` only after the confirmation turn. Missing, invalid, expired, and replayed confirmation IDs are also rejected in the MCP integration tests. |

## Limitations

- Tests use the deterministic parser; no live Gemini API key was configured. The optional model-enrichment path was not exercised.
- This audit used backend requests/tests, not a browser-driven conversation session.
- M6 intent 5 did not reach an order preview; its specific dataset/location mismatch is recorded in [M6_TEST_REPORT.md](./M6_TEST_REPORT.md).
