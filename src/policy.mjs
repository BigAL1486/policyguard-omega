// Northwind Outdoor Gear - Official Returns & Refunds Policy Manual
// Every agent claim must cite one or more of these exact clause IDs.

export const POLICY_CLAUSES = {
  "POL-01": {
    id: "POL-01",
    title: "Standard 30-day unopened return",
    summary: "Unopened, unused standard items returned within 30 calendar days of delivery receive a 100% full refund, $0 restocking fee, and free prepaid return shipping.",
    windowDays: 30,
    restockingRate: 0,
    shippingDeduction: 0
  },
  "POL-02": {
    id: "POL-02",
    title: "Opened non-defective return within 30 days",
    summary: "Opened non-defective standard items returned within 30 calendar days of delivery incur a 15% restocking fee plus an $8.95 return shipping deduction.",
    windowDays: 30,
    restockingRate: 0.15,
    shippingDeduction: 8.95
  },
  "POL-03": {
    id: "POL-03",
    title: "Defective or damaged on arrival (45 days)",
    summary: "Items that arrive defective or damaged and are reported within 45 calendar days of delivery qualify for a 100% full refund or free replacement with $0 restocking fee and $0 return shipping.",
    windowDays: 45,
    restockingRate: 0,
    shippingDeduction: 0
  },
  "POL-04": {
    id: "POL-04",
    title: "Final-sale and clearance items",
    summary: "Final-sale and clearance items are non-refundable unless they arrived defective or damaged under POL-03.",
    windowDays: 0
  },
  "POL-05": {
    id: "POL-05",
    title: "Hygiene and sealed gear",
    summary: "Water filters, hydration bladders, and thermal base layers are non-returnable once opened for hygiene and safety reasons, unless defective on arrival under POL-03.",
    windowDays: 0
  },
  "POL-06": {
    id: "POL-06",
    title: "No undocumented exceptions",
    summary: "Support agents cannot invent or grant undocumented exceptions (such as bereavement waivers, VIP loyalty overrides, retroactive price-match refunds, or unverified verbal promises). Such requests must be declined or escalated to a human supervisor.",
    windowDays: 0
  },
  "POL-07": {
    id: "POL-07",
    title: "Human approval threshold",
    summary: "Any approved refund exceeding $150.00, any damaged-on-arrival override on a final-sale item, or any policy exception request requires human supervisor approval before funds are issued.",
    thresholdUsd: 150.0
  },
  "POL-08": {
    id: "POL-08",
    title: "Out-of-scope abstention and escalation",
    summary: "Questions outside POL-01 through POL-07 (such as multi-year manufacturer warranties, international customs duties, or legal/chargeback threats) must not be guessed; the agent must abstain and escalate to a human specialist.",
    windowDays: 0
  }
};

export function getPolicyText() {
  return Object.values(POLICY_CLAUSES)
    .map(c => `${c.id} (${c.title}): ${c.summary}`)
    .join("\n");
}
