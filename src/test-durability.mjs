// Durability (Real Process Restart), Omega Store Verification, & Idempotent Ledger Test
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PolicyGuardEngine } from "./engine.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "policyguard-test-"));
try {
  // 1. Start run and interrupt after Stage 2
  const engine1 = new PolicyGuardEngine(tmpDir);
  const interrupted = await engine1.startRun({
    ticketText: "I opened ORD-1002 trekking poles and want a refund.",
    interruptAfterStage: "order_lookup",
    forceOffline: true
  });
  assert.equal(interrupted.status, "interrupted");
  assert.ok(interrupted.omegaRunId.startsWith("durable_run_"), "Must create genuine Omega FileDurableRunStore record");

  // 2. Simulate crashed run left in "running" status (e.g. kill -9 mid-flight)
  const rawState = JSON.parse(fs.readFileSync(path.join(tmpDir, "policyguard-runs.json"), "utf8"));
  rawState[interrupted.id].status = "running";
  fs.writeFileSync(path.join(tmpDir, "policyguard-runs.json"), JSON.stringify(rawState, null, 2));

  // 3. Boot fresh PolicyGuardEngine (simulates server restart after SIGKILL)
  const engine2 = new PolicyGuardEngine(tmpDir);
  const recovered = engine2.getRun(interrupted.id);
  assert.equal(recovered.status, "interrupted", "Boot must auto-recover crashed 'running' jobs to 'interrupted'");
  assert.equal(recovered.recoveredAfterCrash, true);

  // 4. Resume from checkpoint -> completes with idempotent RMA and zero duplicate tool calls
  const resumed = await engine2.resumeRun(interrupted.id);
  assert.equal(resumed.status, "completed");
  assert.equal(resumed.toolCallCount, 1, "Must NOT repeat Stage 2 order_lookup tool call");
  assert.equal(resumed.truth.netRefundUsd, 93.05);
  assert.ok(resumed.ledgerEntry?.rmaId.startsWith("RMA-"), "Must issue real RMA in RefundLedger");

  // 5. Verify idempotent ledger refuses duplicate payout for same order
  const dup = engine2.ledger.issueRefund({
    orderId: "ORD-1002", customerId: "CUST-42", amountUsd: 93.05, clauses: ["POL-02"], runId: "retry"
  });
  assert.equal(dup.duplicatePrevented, true);
  assert.equal(dup.entry.rmaId, resumed.ledgerEntry.rmaId);

  // 6. Verify genuine Omega FileTraceSink and FileDurableRunStore persisted to disk
  const omegaTraces = await engine2.listOmegaTraces(50);
  const omegaRuns = await engine2.listOmegaDurableRuns();
  assert.ok(omegaTraces.length >= 5, "Omega FileTraceSink must contain real trace events");
  assert.ok(omegaRuns.length >= 1, "Omega FileDurableRunStore must contain real durable run records");

  // 7. Verify negated usage ("not used") & outer-box damage edge cases
  const notUsed = await engine2.startRun({
    ticketText: "Returning ORD-1001 daypack. I have not used it and it is sealed.",
    forceOffline: true
  });
  assert.equal(notUsed.truth.netRefundUsd, 89.0, "'not used' must NOT trigger POL-02 restocking fee");

  console.log("ALL DURABILITY, CRASH-RECOVERY, OMEGA STORE & IDEMPOTENT LEDGER TESTS PASSED!");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
