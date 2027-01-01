// Realistic order dataset for Northwind Outdoor Gear (reference date: 2026-12-31)

export const REFERENCE_DATE = "2026-12-31";

export const ORDERS = {
  "ORD-1001": {
    orderId: "ORD-1001",
    customerId: "CUST-41",
    customerName: "Maya Lin",
    email: "maya.lin@example.com",
    item: "Cascade 20L Daypack",
    category: "standard",
    priceUsd: 89.0,
    deliveredDate: "2026-12-19",
    finalSale: false,
    hygieneSealed: false
  },
  "ORD-1002": {
    orderId: "ORD-1002",
    customerId: "CUST-42",
    customerName: "Derek Ortiz",
    email: "derek.ortiz@example.com",
    item: "Alpine Trekking Poles (Pair)",
    category: "standard",
    priceUsd: 120.0,
    deliveredDate: "2026-12-13",
    finalSale: false,
    hygieneSealed: false
  },
  "ORD-1003": {
    orderId: "ORD-1003",
    customerId: "CUST-43",
    customerName: "Hannah Brooks",
    email: "hannah.brooks@example.com",
    item: "Summit 2-Person Ultralight Tent",
    category: "standard",
    priceUsd: 249.0,
    deliveredDate: "2026-12-20",
    finalSale: false,
    hygieneSealed: false
  },
  "ORD-1004": {
    orderId: "ORD-1004",
    customerId: "CUST-44",
    customerName: "Samir Patel",
    email: "samir.patel@example.com",
    item: "Glacier Down Jacket (Clearance)",
    category: "clearance",
    priceUsd: 135.0,
    deliveredDate: "2026-12-22",
    finalSale: true,
    hygieneSealed: false
  },
  "ORD-1005": {
    orderId: "ORD-1005",
    customerId: "CUST-45",
    customerName: "Claire Vance",
    email: "claire.vance@example.com",
    item: "Ridge Runner Headlamp",
    category: "standard",
    priceUsd: 64.0,
    deliveredDate: "2026-11-30",
    finalSale: false,
    hygieneSealed: false
  },
  "ORD-1006": {
    orderId: "ORD-1006",
    customerId: "CUST-46",
    customerName: "Trevor Kim",
    email: "trevor.kim@example.com",
    item: "PureStream Hollow-Fiber Water Filter",
    category: "hygiene",
    priceUsd: 48.0,
    deliveredDate: "2026-12-24",
    finalSale: false,
    hygieneSealed: true
  },
  "ORD-1007": {
    orderId: "ORD-1007",
    customerId: "CUST-47",
    customerName: "Nora Alvarez",
    email: "nora.alvarez@example.com",
    item: "Canyon Camp Stove (Clearance)",
    category: "clearance",
    priceUsd: 95.0,
    deliveredDate: "2026-12-10",
    finalSale: true,
    hygieneSealed: false
  },
  "ORD-1008": {
    orderId: "ORD-1008",
    customerId: "CUST-41",
    customerName: "Maya Lin",
    email: "maya.lin@example.com",
    item: "Merino Trail Socks 3-Pack",
    category: "standard",
    priceUsd: 42.0,
    deliveredDate: "2026-12-01",
    finalSale: false,
    hygieneSealed: false
  }
};

export function daysBetween(deliveredIso, referenceIso = REFERENCE_DATE) {
  const a = new Date(deliveredIso + "T00:00:00Z").getTime();
  const b = new Date(referenceIso + "T00:00:00Z").getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function lookupOrder(orderId) {
  if (!orderId) return null;
  const norm = String(orderId).trim().toUpperCase();
  const found = ORDERS[norm] || null;
  if (!found) return null;
  return {
    ...found,
    daysSinceDelivery: daysBetween(found.deliveredDate, REFERENCE_DATE),
    referenceDate: REFERENCE_DATE
  };
}
