// Real batch stock for the "natitira" counter in the red top bar.
// Pancake does not track grape stock (its quantities are placeholders), so the
// owner gives the real count of rooted cuttings on hand. Set pcs to that number
// and since to when it was counted (ISO time, Manila). Pieces in real orders
// after that time are subtracted. Leave pcs null to hide the counter.
export const stock = {
  pcs: null, // e.g. 3000
  since: null, // e.g. "2026-12-12T08:00:00+08:00"
  lowAt: 500, // below this, the hourly update warns the owner to recount
};
