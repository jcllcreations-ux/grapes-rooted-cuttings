// Duplicate guard: before creating an order, look up this phone's recent
// Pancake orders. Stops a double tap, a retry or a Back-button resubmit from
// creating a second order, and stops an "abandoned form" being saved for a
// customer who has already ordered.
import { orders } from "./pancake.mjs";

const ORDER_WINDOW_MIN = 120; // same phone + same pack within 2 hours = same order
const ABANDON_WINDOW_MIN = 24 * 60; // already ordered today = never save an abandoned form
const DEAD = new Set([6, 7]); // canceled, removed

const ageMin = (o) => (Date.now() - Date.parse(String(o.inserted_at || "").slice(0, 19) + "Z")) / 60000;
const hasVariation = (o, variationIds) => (o.items || []).some((i) => variationIds.includes(i.variation_id));

export async function recentForPhone(phone) {
  try {
    const res = await orders.byPhone(phone);
    return (res.data || []).filter((o) => !DEAD.has(Number(o.status)) && String(o.bill_phone_number || "").endsWith(phone.slice(-10)));
  } catch (err) {
    console.warn("Duplicate check skipped", err.message);
    return []; // never block a real order because the lookup failed
  }
}

// A real (submitted) order for this phone with the same pack, placed recently.
export const findDuplicateOrder = (list, variationIds) =>
  list.find((o) => !o.is_abandoned_order && ageMin(o) <= ORDER_WINDOW_MIN && hasVariation(o, variationIds)) || null;

// Any real order for this phone today (then no abandoned form is needed).
export const findAnyRealOrder = (list) => list.find((o) => (o.items || []).length && ageMin(o) <= ABANDON_WINDOW_MIN) || null;

// An open abandoned draft for this phone, to update instead of adding another.
// Only our own ₱0 drafts (no items, our note): Webcake also marks some real
// orders is_abandoned_order=true, and those must never be overwritten.
const isOurDraft = (o) => o.is_abandoned_order && !(o.items || []).length && /ABANDONED FORM/.test(o.note || "");
export const findDraft = (list) => list.find((o) => isOurDraft(o) && ageMin(o) <= ABANDON_WINDOW_MIN) || null;

// Another real order from the same customer in the last 3 days: same phone,
// or the same full name (people sometimes use a second number).
const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const isOtherReal = (o, selfId) => (o.items || []).length && String(o.id) !== String(selfId) && ageMin(o) <= 3 * 24 * 60;
export async function looksDuplicate({ name }, recent, selfId) {
  if (recent.some((o) => isOtherReal(o, selfId))) return true;
  const nm = fold(name);
  if (nm.length < 6 || !nm.includes(" ")) return false;
  try {
    const res = await orders.byPhone(name, 10);
    return (res.data || []).some((o) => !DEAD.has(Number(o.status)) && isOtherReal(o, selfId) && fold(o.bill_full_name) === nm);
  } catch {
    return false;
  }
}
