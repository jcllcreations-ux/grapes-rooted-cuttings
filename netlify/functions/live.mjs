// POST /api/live: "still here" ping from js/scroll-track.js (visit id and
// campaign id only, no personal data). One record per visit per Manila day in
// Netlify Blobs "live-visits": {first, last, campaign}. Read at /api/traffic.
import { getStore } from "@netlify/blobs";
import { json } from "../lib/order.mjs";

const phDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);

export default async (req) => {
  if (req.method !== "POST") return json(405, { ok: false });
  let b;
  try { b = await req.json(); } catch { return json(400, { ok: false }); }
  const sid = String(b.sid || "").replace(/[^\w]/g, "").slice(0, 24);
  if (!sid) return json(400, { ok: false });
  const store = getStore("live-visits");
  const key = `${phDay()}/${sid}`;
  const now = new Date().toISOString();
  const old = await store.get(key, { type: "json" }).catch(() => null);
  await store.setJSON(key, {
    first: (old && old.first) || now,
    last: now,
    campaign: String(b.campaign || "").replace(/\D/g, "").slice(0, 25) || (old && old.campaign) || "",
  });
  return json(200, { ok: true });
};

export const config = { path: "/api/live" };
