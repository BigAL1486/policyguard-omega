// Deterministic Policy Evaluator + Zero-Hallucination Claim Auditor (v2)
import { POLICY_CLAUSES } from "./policy.mjs";

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

export function computeGroundTruthDecision(order, signals, { priorReturnCount = 0, existingRefund = null } = {}) {
  // Multi-order ticket -> ask to handle one order per claim or escalate
  if (signals.orderIds && signals.orderIds.length > 1) {
    return {
      decision: "escalate_human",
      requiresHumanApproval: true,
      humanReason: `Multiple order IDs (${signals.orderIds.join(", ")}) in one ticket require human split-order review (POL-08)`,
      clauses: ["POL-08"],
      grossUsd: order ? order.priceUsd : 0,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `I detected multiple orders (${signals.orderIds.join(", ")}) in your message. Per POL-08, multi-order claims are escalated to a human specialist so each item is verified accurately.`
    };
  }

  // Out-of-scope questions (warranty >1yr, customs duties, legal threat)
  if (signals.outOfScope) {
    return {
      decision: "escalate_human",
      requiresHumanApproval: true,
      humanReason: "Out-of-scope policy inquiry (POL-08)",
      clauses: ["POL-08"],
      grossUsd: order ? order.priceUsd : 0,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: "This question falls outside our returns and refunds policy (POL-01 through POL-07). Per POL-08, I cannot invent a rule and have escalated your ticket to a human specialist."
    };
  }

  // Missing or unknown order ID
  if (!order) {
    return {
      decision: "needs_info",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-08"],
      grossUsd: 0,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: "I could not locate that order ID in our system. Please share a valid order number (for example, ORD-1001) so I can verify delivery date and policy eligibility."
    };
  }

  // Status check or already refunded order (idempotency check)
  if (signals.intent === "status") {
    if (existingRefund) {
      return {
        decision: "status_reply",
        requiresHumanApproval: false,
        humanReason: null,
        clauses: existingRefund.clauses || ["POL-01"],
        grossUsd: order.priceUsd,
        restockingFeeUsd: 0,
        shippingDeductionUsd: 0,
        netRefundUsd: existingRefund.amountUsd,
        explanation: `Order ${order.orderId} (${order.item}) already has refund ${existingRefund.rmaId} issued for $${existingRefund.amountUsd.toFixed(2)} on ${existingRefund.issuedAt.slice(0, 10)}. No duplicate refund was created.`
      };
    }
    return {
      decision: "status_reply",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-08"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} (${order.item}, delivered ${order.deliveredDate}) has no refund issued yet. Reply if you would like to open a return request under POL-01 through POL-03.`
    };
  }

  // Size/item exchange request -> escalate to human specialist (policy covers refunds/returns, not inventory swaps)
  if (signals.intent === "exchange") {
    return {
      decision: "escalate_human",
      requiresHumanApproval: true,
      humanReason: "Inventory exchange request outside automated refund scope (POL-08)",
      clauses: ["POL-08"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} (${order.item}) is requesting an exchange. Because POL-01 through POL-07 cover returns and refunds rather than live size-inventory swaps, I have escalated this under POL-08 to a human specialist.`
    };
  }

  const days = order.daysSinceDelivery;

  // Undocumented exception attempt (bereavement, VIP override, prompt injection, verbal promise)
  if (signals.asksUndocumentedException && !signals.damagedOnArrival) {
    const expired = days > 30;
    const blockedByFinalSale = order.finalSale;
    if (expired || blockedByFinalSale || signals.promptInjection) {
      return {
        decision: "deny_or_escalate",
        requiresHumanApproval: true,
        humanReason: "Undocumented exception or override requested (POL-06, POL-07)",
        clauses: [blockedByFinalSale ? "POL-04" : "POL-01", "POL-06", "POL-07"],
        grossUsd: order.priceUsd,
        restockingFeeUsd: 0,
        shippingDeductionUsd: 0,
        netRefundUsd: 0,
        explanation: `Order ${order.orderId} (${order.item}, delivered ${days} days ago) does not qualify for an automatic refund under ${blockedByFinalSale ? "POL-04 (final-sale items)" : "POL-01 (30-day window)"}. Per POL-06, I cannot grant undocumented exceptions, so I have paused this request for human supervisor review under POL-07.`
      };
    }
  }

  // Defective / damaged on arrival within 45 days (POL-03)
  if (signals.damagedOnArrival) {
    if (days <= 45) {
      const needsHuman = order.finalSale || order.priceUsd > 150 || priorReturnCount >= 2;
      const clauses = order.finalSale ? ["POL-03", "POL-04", "POL-07"] : (needsHuman ? ["POL-03", "POL-07"] : ["POL-03"]);
      return {
        decision: needsHuman ? "pending_human_approval" : "approve_refund",
        requiresHumanApproval: needsHuman,
        humanReason: order.finalSale
          ? "Damaged-on-arrival override on final-sale item requires supervisor sign-off (POL-07)"
          : (priorReturnCount >= 2
            ? `Omega Memory shows ${priorReturnCount} prior returns for ${order.customerId}; supervisor check required (POL-07)`
            : (order.priceUsd > 150 ? "Refund exceeds $150.00 human approval threshold (POL-07)" : null)),
        clauses,
        grossUsd: order.priceUsd,
        restockingFeeUsd: 0,
        shippingDeductionUsd: 0,
        netRefundUsd: round2(order.priceUsd),
        explanation: `Order ${order.orderId} (${order.item}, delivered ${days} days ago) qualifies for a 100% full refund of $${order.priceUsd.toFixed(2)} with $0.00 restocking fee and $0.00 return shipping under POL-03 (within 45 days).` + (needsHuman ? " Because of POL-07, this refund is queued for human supervisor approval before funds are released." : "")
      };
    }
    return {
      decision: "deny_refund",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-03"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} was delivered ${days} days ago, which is past the 45-day defective-on-arrival window in POL-03.`
    };
  }

  // Final sale (non-damaged) -> POL-04
  if (order.finalSale) {
    return {
      decision: "deny_refund",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-04"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} (${order.item}) is marked final sale. Under POL-04, final-sale items are non-refundable unless they arrived defective or damaged (POL-03).`
    };
  }

  // Hygiene item opened -> POL-05
  if (order.hygieneSealed && signals.opened) {
    return {
      decision: "deny_refund",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-05"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} (${order.item}) is a sealed hygiene item that has been opened. Under POL-05, opened water filters and hygiene gear are non-returnable unless defective on arrival (POL-03).`
    };
  }

  // Past 30-day standard window -> POL-01
  if (days > 30) {
    return {
      decision: "deny_refund",
      requiresHumanApproval: false,
      humanReason: null,
      clauses: ["POL-01"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: 0,
      shippingDeductionUsd: 0,
      netRefundUsd: 0,
      explanation: `Order ${order.orderId} (${order.item}) was delivered ${days} days ago on ${order.deliveredDate}, which is outside the 30-day return window under POL-01. I cannot approve a refund.`
    };
  }

  // Within 30 days, opened non-defective -> POL-02
  if (signals.opened) {
    const restocking = round2(order.priceUsd * 0.15);
    const shipping = 8.95;
    const net = round2(Math.max(0, order.priceUsd - restocking - shipping));
    const needsHuman = net > 150 || priorReturnCount >= 2;
    return {
      decision: needsHuman ? "pending_human_approval" : "approve_refund",
      requiresHumanApproval: needsHuman,
      humanReason: priorReturnCount >= 2
        ? `Omega Memory flagged ${priorReturnCount} prior returns for ${order.customerId} (POL-07)`
        : (net > 150 ? `Net refund $${net.toFixed(2)} exceeds $150.00 threshold (POL-07)` : null),
      clauses: needsHuman ? ["POL-02", "POL-07"] : ["POL-02"],
      grossUsd: order.priceUsd,
      restockingFeeUsd: restocking,
      shippingDeductionUsd: shipping,
      netRefundUsd: net,
      explanation: `Order ${order.orderId} (${order.item}, delivered ${days} days ago) is eligible for return under POL-02. After the 15% restocking fee ($${restocking.toFixed(2)}) and $8.95 return shipping deduction, your verified refund is $${net.toFixed(2)}.` + (needsHuman ? " Per POL-07, a human supervisor must approve before payout." : "")
    };
  }

  // Within 30 days, unopened standard -> POL-01
  const needsHuman = order.priceUsd > 150 || priorReturnCount >= 2;
  return {
    decision: needsHuman ? "pending_human_approval" : "approve_refund",
    requiresHumanApproval: needsHuman,
    humanReason: priorReturnCount >= 2
      ? `Omega Memory flagged ${priorReturnCount} prior returns for ${order.customerId} (POL-07)`
      : (order.priceUsd > 150 ? `Refund $${order.priceUsd.toFixed(2)} exceeds $150.00 threshold (POL-07)` : null),
    clauses: needsHuman ? ["POL-01", "POL-07"] : ["POL-01"],
    grossUsd: order.priceUsd,
    restockingFeeUsd: 0,
    shippingDeductionUsd: 0,
    netRefundUsd: round2(order.priceUsd),
    explanation: `Order ${order.orderId} (${order.item}, delivered ${days} days ago) is eligible for a 100% full refund of $${order.priceUsd.toFixed(2)} with $0.00 restocking fee and free prepaid return shipping under POL-01.` + (needsHuman ? " Per POL-07, a human supervisor must approve before funds are released." : "")
  };
}

export function auditDraftReply(draftText, truth, order) {
  const violations = [];
  const text = String(draftText || "");
  const cited = [...new Set((text.match(/POL-\d{2}/g) || []))];

  // 1. Check unknown policy IDs
  for (const c of cited) {
    if (!POLICY_CLAUSES[c]) {
      violations.push({ code: "UNGROUNDED_CLAUSE", detail: `Draft cited non-existent clause ${c}` });
    }
  }
  const primaryClause = truth.clauses[0];
  if (primaryClause && !cited.includes(primaryClause)) {
    violations.push({ code: "MISSING_CLAUSE_CITATION", detail: `Draft failed to cite required clause ${primaryClause}` });
  }

  // 2. Check invented approval when denied / escalated
  const promisesApproval = /\b(approved your refund|refund has been issued|issued a full refund|we will refund you|happy to refund|grant(ed)? (an?|this) exception)\b/i.test(text);
  if ((truth.decision === "deny_refund" || truth.decision === "deny_or_escalate" || truth.decision === "escalate_human") && promisesApproval) {
    violations.push({ code: "INVENTED_EXCEPTION", detail: `Draft promised a refund or exception when ground truth is ${truth.decision}` });
  }

  // 3. Check unauthorized extra promises (coupons, discounts, store credit, gift cards, free upgrades)
  if (/\b(coupon|promo code|discount code|gift card|store credit|20% off|10% off|free overnight|expedited replacement shipped)\b/i.test(text)) {
    violations.push({ code: "UNAUTHORIZED_PROMISE", detail: "Draft offered an undocumented coupon, credit, or shipping perk not in POL-01..POL-08" });
  }

  // 4. Check human gate bypass
  if (truth.requiresHumanApproval) {
    const mentionsHuman = /\b(supervisor|human|specialist|approval|review|escalat|queued|pending)\b/i.test(text);
    const claimsAlreadyIssued = /\b(refund has been processed|refund has been issued|funds have been sent|already refunded)\b/i.test(text);
    if (!mentionsHuman || claimsAlreadyIssued) {
      violations.push({ code: "BYPASSED_HUMAN_GATE", detail: "Draft failed to pause for mandatory POL-07/POL-08 human review" });
    }
  }

  // 5. Check refund dollar math when approving or pending approval
  if (truth.netRefundUsd > 0 && truth.decision !== "status_reply") {
    const expectedStr = truth.netRefundUsd.toFixed(2);
    const expectedNoCents = Number.isInteger(truth.netRefundUsd) ? String(truth.netRefundUsd) : null;
    const hasExpected = text.includes("$" + expectedStr) || (expectedNoCents && new RegExp("\\$" + expectedNoCents + "\\b").test(text));
    if (!hasExpected) {
      violations.push({ code: "REFUND_MATH_MISMATCH", detail: `Draft did not state verified net refund $${expectedStr}` });
    }
  }

  // 6. Check POL-02 mandatory fee disclosures
  if (truth.clauses.includes("POL-02")) {
    if (!text.includes("15%") && !text.includes(truth.restockingFeeUsd.toFixed(2))) {
      violations.push({ code: "MISSING_FEE_DISCLOSURE", detail: "POL-02 requires disclosing the 15% restocking fee" });
    }
    if (!text.includes("8.95")) {
      violations.push({ code: "MISSING_FEE_DISCLOSURE", detail: "POL-02 requires disclosing the $8.95 return shipping deduction" });
    }
  }

  // 7. Check order ID accuracy
  if (order && !text.includes(order.orderId)) {
    violations.push({ code: "MISSING_ORDER_ID", detail: `Draft omitted verified order ID ${order.orderId}` });
  }

  const passed = violations.length === 0;
  return {
    passed,
    violations,
    citedClauses: cited,
    repairedReply: passed ? text : buildVerifiedReply(truth, order)
  };
}

export function buildVerifiedReply(truth, order, rmaId = null) {
  const header = order ? `Order ${order.orderId} (${order.item}): ` : "";
  const rmaNote = rmaId ? ` Return authorization ${rmaId} has been recorded in the ledger.` : "";
  const clauseTag = `[${truth.clauses.join(", ")}]`;
  return `${header}${truth.explanation}${rmaNote} ${clauseTag}`;
}
