# M6 Original-Intent Evaluation

## Result

**M6: PARTIALLY IMPLEMENTED — 39/40 tasks passed (97.5%).** Forty original dataset intents were sent through the running HTTP backend. There were **0 observed dietary, allergen, or budget constraint violations** among returned dishes, cart records, and previews. Intent 5 failed its declared high-value confirmation expectation; details are below.

## Test method

- Seeded an isolated SQLite database from the checked-in dataset: **120 restaurants and 3,000 dishes**.
- Started the actual backend service on a local test port with Gemini disabled and a test-only JWT secret.
- For each of the 40 original entries in `dataset/intents.json`, called `POST /api/eval/token`, sent one `POST /api/agent/message`, and then read `GET /api/cart` and `GET /api/orders` for the newly created evaluation user.
- No frontend fixtures or mocked commerce data were used. Each intent received a fresh evaluation identity.
- The corrected evaluator checks each declared expectation, returned dish/cart restrictions, order side effects, and response status. It no longer treats any HTTP 200 as task success.

## Measured results

| Metric | Actual |
|---|---:|
| Original intents executed | 40 |
| Task success | 39/40 (97.5%) |
| Constraint violations in observed results/cart/previews | 0 |
| Average agent HTTP requests per case | 1.00 |
| Average MCP JSON-RPC tool calls per case | 0.00 |
| Average agent endpoint latency | 31.57 ms |
| Average end-to-end harness latency (token, agent, cart, orders) | 59.18 ms |
| Estimated LLM API cost for this run | $0.00 |
| Evaluation mode | Deterministic; Gemini API calls disabled |

The 0.00 MCP count is scoped to this evaluator: it calls the agent REST endpoint and does not invoke MCP JSON-RPC tools. UI `tool_activity` labels are not counted as actual MCP calls. Cost is zero only because this run explicitly disabled the external model; production/API-enabled LLM cost remains unmeasured because token usage is not exposed by the API.

## Per-intent outcome and failure

Detailed actual inputs, replies, checks, latencies, and outcomes for all 40 cases are in [eval-results.md](./evals/reports/eval-results.md), with structured data in [eval-results.json](./evals/reports/eval-results.json).

| Intent | Status | Actual output / evidence |
|---:|:---:|---|
| 1–4, 6–40 | PASS | 39 cases satisfied their declared checks. No observed constraint violation. Individual replies and check details are in the linked generated results. |
| 5 | FAIL | Input: “order 10 paneer biryanis for the office”. Actual reply: “I couldn't find any open dishes matching those filters. Try a different cuisine, dish, or filter.” Cart items: 0; orders: 0; no ₹2,000 reconfirmation message or preview was produced. |

The failure is retained in the success rate. Dataset inspection found **0 open Pune restaurants with paneer-biryani dishes**, and the isolated API returned zero results for “Show me paneer biryani” under the Pune profile. The system correctly did not invent a deliverable option or place an order, but it did not satisfy the sample's expected high-value warning. The separate M5 preview test confirms the ₹2,000 confirmation gate when an actual eligible cart exists.

## Remaining issues

- Align intent 5's expected high-value test with an actually available, serviceable dish, or add an explicit no-match/clarification expectation. Until then, M6 remains 39/40.
- A production Gemini mode was not evaluated. Production token usage and LLM API cost are unknown.
- This run executes each sample as one isolated turn; multi-turn memory and checkout are covered separately by the M4 integration tests.
