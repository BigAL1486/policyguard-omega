# PolicyGuard

PolicyGuard is a returns and refunds resolution agent built on Future AGI Omega (`@future-agi/omega-core` and `@future-agi/omega-memory`). It is built for **Future AGI Hacks** under **Problem 04 (Customer support and experience)** and **Track 01 (Best agent for a real job)**.

Built by LoopedIn Labs.

## Why we built it

Support bots routinely invent refund exceptions and get companies sued or stuck eating chargebacks. Air Canada had to honor a bereavement refund policy its own chatbot made up. E-commerce teams hit the same problem every week: models forget restocking fees, miss return-window math, or cave to polite override requests.

PolicyGuard separates drafting from policy enforcement. An Omega agent inspects the order and policy manual, then a deterministic ClaimAuditor checks every dollar amount, clause ID, fee disclosure, and human-approval rule before any reply goes out or any refund hits the ledger.

## How it works

1. **Five-stage durable pipeline (`FileDurableRunStore`)**: `intake -> order_lookup -> policy_verify -> claim_audit -> finalize`. Every stage writes a checkpoint to `data/omega-durable-runs.json`. If the process is stopped or killed halfway through a run, PolicyGuard detects the unfinished run on startup, marks it interrupted, and lets you resume from the last completed stage without repeating completed tool calls.
2. **Zero-hallucination ClaimAuditor**: Audits every draft against eight numbered clauses (`POL-01` through `POL-08`). Blocks missing fee disclosures (15% restocking + $8.95 shipping on opened items), invented exceptions (bereavement, VIP overrides, prompt injection), unauthorized perks (coupons, store credit), wrong refund math, and bypassed supervisor gates.
3. **Human supervisor gate (`POL-07` / `POL-08`)**: Refunds over $150, damaged-on-arrival overrides on final-sale items, repeat returners flagged by Omega Memory, and out-of-scope questions park in `FileDurableRunStore` (`waiting_for_input`) until a human approves or declines.
4. **Idempotent RMA refund ledger**: Approved refunds write a unique `RMA-*` record keyed by `orderId` in `data/refund-ledger.json`. Resuming or retrying a run never double-refunds an order.
5. **Customer memory (`FileMemoryStore`)**: Stores user-scoped episodic records (`scope: "user"`, `ownerId`) per customer and flags repeat returners for human review.
6. **Full Omega tracing (`FileTraceSink`)**: Every step emits a validated Omega `TraceEvent` to `data/omega-traces.json`.

## Real bugs caught and fixed during evals

Running our 20-case eval suite caught three real bugs before launch:
- **Negated defect wording**: "they aren't defective" matched the word "defective" and wrongly triggered `POL-03` (100% refund with no fees). Fixed with negation-aware parsing.
- **Negated usage & outer-box damage**: "I have not used it" triggered the opened-item restocking fee, and "the shipping box was damaged, item is fine" triggered a defective-item override. Fixed and locked down in cases `E16` and `E17`.
- **Live LLM fee/math omissions**: On live `google:gemini-3.5-flash-lite`, raw drafts scored **16/20 (80%)**, missing the `$8.95` shipping fee on `POL-02` or omitting exact dollar figures. With `ClaimAuditor` active, PolicyGuard hits **20/20 (100%)** with zero policy violations.

## Screenshots

![PolicyGuard console](screenshots/console.png)

## Live demo

- Live app: https://policyguard-omega-cawtw.sprites.app
- Demo video: [Watch demo](https://policyguard-omega-demo.surge.sh/policyguard-demo.mp4)

## Run locally

Requires Node.js 22.18+ (tested on Node 24).

```bash
git clone https://github.com/BigAL1486/policyguard-omega.git
cd policyguard-omega
npm install

# Optional: set GEMINI_API_KEY for live Omega + Gemini runs
# (Without a key, PolicyGuard runs in deterministic offline mode)
export GEMINI_API_KEY="your-key-here"

# 1. Verify durability, crash recovery, Omega stores, and idempotent RMA ledger
npm test

# 2. Run the 20-case adversarial eval suite
npm run eval

# 3. Start the web console on http://localhost:8080
npm start
```

## License

MIT
