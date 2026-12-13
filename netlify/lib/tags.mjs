// Pancake order tags for the CSR team. Tagging never blocks or fails an order:
// it runs after the order is saved, and errors are only logged.
import { orders } from "./pancake.mjs";

const num = (v, d) => Number(process.env[v] || d);
export const TAG = {
  confirm: num("PANCAKE_TAG_CONFIRM", 45), // "Call confirmation needed"
  duplicate: num("PANCAKE_TAG_DUPLICATE", 49), // "Duplicate Order"
  abandoned: num("PANCAKE_TAG_ABANDONED", 51), // "ABANDONED FORM - TAWAGAN"
};
const NAMES = { 45: "Call confirmation needed", 49: "Duplicate Order", 51: "ABANDONED FORM - TAWAGAN" };

// Sets the order's tags to exactly `ids` (an empty list clears them).
export async function applyTags(id, ids) {
  ids = [...new Set(ids.filter(Boolean))];
  if (!id) return false;
  // Pancake has taken tags both as ids and as {id, name}; try ids first.
  const tries = ids.length ? [ids, ids.map((i) => ({ id: i, name: NAMES[i] }))] : [[]];
  for (const tags of tries) {
    try {
      const res = await orders.update(id, { tags });
      const got = (res?.data?.tags || []).map((t) => Number(t?.id ?? t));
      if (ids.every((i) => got.includes(i))) return true;
    } catch (err) {
      console.warn("Tagging try failed", id, err.message);
    }
  }
  console.warn("Tags not applied", id, ids.join(","));
  return false;
}
