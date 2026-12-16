// POST /api/funnel: one anonymous record per visit from js/form-funnel.js
// (field names and true/false only, no personal data), kept in Netlify Blobs.
// GET /api/funnel?days=3: totals of where visitors stopped in the form.
import { getStore } from "@netlify/blobs";
import { json } from "../lib/order.mjs";

const FIELDS = ["packs", "name", "phone", "province_id", "district_id", "commune_id", "address"];
const LABEL = { packs: "Pack", name: "Pangalan", phone: "Mobile number", province_id: "Province", district_id: "City", commune_id: "Barangay", address: "House no./street" };
const phDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const store = () => getStore("form-funnel");

function sanitize(b) {
  const sid = String(b.sid || "").replace(/[^\w]/g, "").slice(0, 24);
  if (!sid) return null;
  const touched = (Array.isArray(b.touched) ? b.touched : []).filter((f) => FIELDS.includes(f)).slice(0, 10);
  const filled = Object.fromEntries(FIELDS.map((f) => [f, Boolean(b.filled && b.filled[f])]));
  const errors = Object.fromEntries(FIELDS.filter((f) => b.errors && b.errors[f]).map((f) => [f, Math.min(20, Number(b.errors[f]) || 1)]));
  return {
    sid, touched, filled, errors,
    phone_ok: Boolean(b.phone_ok),
    submits: Math.min(20, Number(b.submits) || 0),
    variant: ["p5", "p15", "p20", "p25", "p35"].includes(b.variant) ? b.variant : "",
    campaign: String(b.campaign || "").replace(/\D/g, "").slice(0, 25),
    w: Math.min(5000, Number(b.w) || 0),
    addr: b.addr === "search" ? "search" : "dropdowns",
    at: new Date().toISOString(),
  };
}

// Where the visitor stopped: the first field (in form order) still empty.
const stopAt = (r) => {
  if (r.submits && !Object.keys(r.errors).length) return "submitted";
  if (!r.phone_ok && r.filled.phone) return "phone";
  return FIELDS.find((f) => f !== "packs" && !r.filled[f]) || "submitted";
};

export default async (req) => {
  if (req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json(400, { ok: false }); }
    const r = sanitize(b);
    if (!r) return json(400, { ok: false });
    await store().setJSON(`${phDay()}/${r.sid}`, r);
    return json(200, { ok: true });
  }
  const days = Math.min(14, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 2));
  const visits = [];
  for (let i = 0; i < days; i++) {
    const { blobs } = await store().list({ prefix: phDay(Date.now() - i * 86400e3) + "/" });
    for (const { key } of blobs) {
      const r = await store().get(key, { type: "json" });
      if (r) visits.push(r);
    }
  }
  visits.sort((a, b) => (a.at < b.at ? 1 : -1));
  const stopped = {}, errors = {};
  for (const v of visits) {
    const s = stopAt(v);
    const k = s === "submitted" ? "Nag-submit" : `Huminto sa ${LABEL[s]}`;
    stopped[k] = (stopped[k] || 0) + 1;
    for (const f of Object.keys(v.errors)) errors[LABEL[f]] = (errors[LABEL[f]] || 0) + 1;
  }
  // Before/after the address search: share of form starters who submitted.
  const byAddr = {};
  for (const v of visits) {
    const m = v.addr || "dropdowns";
    byAddr[m] = byAddr[m] || { form_starts: 0, submitted: 0 };
    byAddr[m].form_starts++;
    if (stopAt(v) === "submitted") byAddr[m].submitted++;
  }
  for (const m of Object.values(byAddr)) m.rate = m.form_starts ? Math.round((100 * m.submitted) / m.form_starts) + "%" : "0%";
  return json(200, {
    days, form_starts: visits.length, by_address_mode: byAddr, stopped, errors_shown: errors,
    recent: visits.slice(0, 25).map((v) => ({ at: v.at, stop: stopAt(v), touched: v.touched, phone_ok: v.phone_ok, submits: v.submits, variant: v.variant, campaign: v.campaign, addr: v.addr || "dropdowns" })),
  });
};

export const config = { path: "/api/funnel" };
