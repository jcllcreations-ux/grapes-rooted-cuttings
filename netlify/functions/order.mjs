// POST /api/order: validates the form and creates (or completes) the order in
// Pancake POS, then reports the Purchase to Meta's Conversions API.
import { parseForm, buildPancakeOrder, json } from "../lib/order.mjs";
import { orders, PancakeError } from "../lib/pancake.mjs";
import { sendPurchase } from "../lib/meta.mjs";
import { recentForPhone, findDuplicateOrder, findDraft, looksDuplicate } from "../lib/dedupe.mjs";
import { applyTags, TAG } from "../lib/tags.mjs";
import { noteSiteOrder } from "../lib/sitestats.mjs";
import { emailNewOrder } from "../lib/notify.mjs";

// Pancake sometimes fails for a moment. Try once more before showing the buyer
// an error, but first look the order up: the failed call may have saved it.
// If that lookup fails too, give up, so a retry never makes a double order.
async function createOrder(order, phone, variationIds) {
  try {
    return orderId(await orders.create(order));
  } catch (err) {
    const status = err instanceof PancakeError ? Number(err.status) : 0;
    if (status >= 400 && status < 500 && status !== 429) throw err;
    console.warn("Order create failed, trying once more", err.message);
    await new Promise((r) => setTimeout(r, 700));
    const res = await orders.byPhone(phone);
    const saved = findDuplicateOrder(
      (res.data || []).filter((o) => ![6, 7].includes(Number(o.status)) && String(o.bill_phone_number || "").endsWith(phone.slice(-10))),
      variationIds
    );
    return saved ? saved.id : orderId(await orders.create(order));
  }
}

const orderId = (res) => res?.data?.id ?? res?.id ?? null;

export default async (req, context) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  let input;
  try {
    input = await req.json();
  } catch {
    return json(400, { ok: false, error: "Bad request" });
  }

  // Honeypot: real people never fill this hidden field.
  if (input.website) return json(200, { ok: true, order_id: null });

  const { errors, value } = parseForm(input);
  if (Object.keys(errors).length) return json(422, { ok: false, errors });

  const { order, total, chosen } = buildPancakeOrder(value);
  const variationIds = chosen.map((p) => p.variationId);

  // Same phone + same pack already ordered recently: don't create a second
  // order or send a second Purchase; just show the thank-you page again.
  const recent = await recentForPhone(value.phone);
  const dup = findDuplicateOrder(recent, variationIds);
  if (dup) {
    console.log("Duplicate order blocked for existing order", dup.id);
    return json(200, { ok: true, order_id: dup.id, value: total, currency: "PHP", duplicate: true });
  }

  let id, draftUsed = false;
  try {
    // If this visitor was saved earlier as an abandoned form, complete that
    // order instead of creating a duplicate.
    const draftId = String(input.draft_order_id || "").replace(/[^\w-]/g, "") || String(findDraft(recent)?.id || "");
    if (draftId) {
      try {
        id = orderId(await orders.update(draftId, order)) ?? draftId;
        draftUsed = true;
      } catch (err) {
        console.warn("Draft update failed, creating a new order", err.message);
      }
    }
    if (!id) id = await createOrder(order, value.phone, variationIds);
  } catch (err) {
    const detail = err instanceof PancakeError ? JSON.stringify(err.body).slice(0, 500) : err.message;
    console.error("Order failed", detail);
    return json(502, {
      ok: false,
      error: "Hindi namin na-save ang order. Paki-try ulit o i-message kami sa Facebook.",
    });
  }

  // Tags for the CSR team (user's rule, Dec 13): a complete order gets no
  // "Call confirmation needed"; only one whose city/barangay was not picked
  // does. A second order from the same customer gets "Duplicate Order".
  // Setting the list also clears the abandoned-form tag when a draft converts.
  try {
    const dupe = await looksDuplicate(value, recent, id);
    const tags = [value.addrUnverified && TAG.confirm, dupe && TAG.duplicate].filter(Boolean);
    if (tags.length || draftUsed) await applyTags(id, tags);
  } catch (err) {
    console.warn("Tagging skipped", err.message);
  }

  if (!value.test) await noteSiteOrder("order", id, total, { exit_offer: value.exitOffer ? 1 : 0, draft: draftUsed ? 1 : 0 });

  // Real-time email to the owner (runs alongside CAPI; never blocks the order).
  const mail = emailNewOrder({ id, total, value, chosen, draftUsed, test: value.test });

  const capi = await sendPurchase({
    value: total,
    eventId: value.eventId,
    eventSourceUrl: value.pageUrl,
    phone: value.phone,
    name: value.name,
    cityName: value.districtName,
    provinceName: value.provinceName,
    ip: context.ip,
    userAgent: req.headers.get("user-agent"),
    fbp: value.fbp,
    fbc: value.fbc,
    contentIds: variationIds,
    test: value.test,
  });

  const email = await mail;

  return json(200, { ok: true, order_id: id, value: total, currency: "PHP", content_ids: variationIds, ...(value.test ? { test: true, capi, email } : {}) });
};

export const config = { path: "/api/order" };
