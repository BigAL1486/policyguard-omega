// Idempotent Refund & Return-Label Ledger (prevents double-refunds across crash/resume)
import fs from "node:fs";
import path from "node:path";

export class RefundLedger {
  constructor(filePath) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.entries = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        return JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      }
    } catch {}
    return {};
  }

  _save() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.entries, null, 2));
  }

  getByOrderId(orderId) {
    return this.entries[orderId] || null;
  }

  /**
   * Idempotent refund issuance keyed by orderId.
   * Calling twice after a crash/resume returns the existing RMA & ledger entry without duplicating payout.
   */
  issueRefund({ orderId, customerId, amountUsd, clauses, runId, approvedBy = "PolicyGuard" }) {
    if (this.entries[orderId]) {
      return { created: false, duplicatePrevented: true, entry: this.entries[orderId] };
    }
    const entry = {
      rmaId: "RMA-" + orderId.replace(/[^0-9]/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
      orderId,
      customerId,
      amountUsd,
      clauses,
      runId,
      approvedBy,
      issuedAt: new Date().toISOString()
    };
    this.entries[orderId] = entry;
    this._save();
    return { created: true, duplicatePrevented: false, entry };
  }

  list() {
    return Object.values(this.entries).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }
}
