// Real batch stock for the "natitira" counter in the red top bar.
// Pancake does not track grape stock (its quantities are placeholders), so the
// owner gives the real count of rooted cuttings on hand. Set pcs to that number
// and since to when it was counted (ISO time, Manila). Pieces in real orders
// after that time are subtracted. Leave pcs null to hide the counter.
export const stock = {
  pcs: 1384, // owner's count, Dec 12 2026 1:34 AM Manila
  since: "2026-12-12T01:34:00+08:00",
  unit: "bundles", // "bundles": one bundle per ordered pack; "pcs": pieces
  lowAt: 300, // below this (~2-3 days of orders), the hourly update warns the owner
};
