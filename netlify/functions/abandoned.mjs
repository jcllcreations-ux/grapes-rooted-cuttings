// POST /api/abandoned: saves a visitor who typed a valid phone number but has
// not submitted yet, as a "new" Pancake order marked abandoned, so the team
// can call them back. Returns the order id; /api/order later completes it.
import { parseForm, buildPancakeOrder, json } from "../lib/order.mjs";
import { orders } from "../lib/pancake.mjs";
import { recentForPhone, findAnyRealOrder, findDraft } from "../lib/dedupe.mjs";
import { applyTags, TAG } from "../lib/tags.mjs";
import { noteSiteOrder } from "../lib/sitestats.mjs";

export default async (req) => {
  if (req.method !== "POST") return json(405, { ok: false });

  let input;
  try {
    input = await req.json();
  } catch {
    return json(400, { ok: false });
  }
  if (input.website) return json(200, { ok: true, draft_order_id: null });

  const { errors, value } = parseForm(input, { partial: true });
  if (errors.phone) return json(422, { ok: false, errors: { phone: errors.phone } });

  const { order } = buildPancakeOrder(value, { abandoned: true });
  const recent = await recentForPhone(value.phone);
  // Already ordered today (e.g. came back with the Back button): nothing to save.
  if (findAnyRealOrder(recent)) return json(200, { ok: true, draft_order_id: null, already_ordered: true });
  const existing = String(input.draft_order_id || "").replace(/[^\w-]/g, "") || String(findDraft(recent)?.id || "");

  try {
    const res = existing ? await orders.update(existing, order) : await orders.create(order);
    const id = res?.data?.id || res?.id || existing || null;
    if (id && !existing) await applyTags(id, [TAG.confirm, TAG.abandoned]).catch(() => {});
    if (id && !existing && !value.test) await noteSiteOrder("draft", id, 0, { exit_phone: input.exit_phone ? 1 : 0 });
    return json(200, { ok: true, draft_order_id: id });
  } catch (err) {
    console.error("Abandoned save failed", err.message, JSON.stringify(err.body || {}).slice(0, 300));
    return json(200, { ok: false });
  }
};

export const config = { path: "/api/abandoned" };
