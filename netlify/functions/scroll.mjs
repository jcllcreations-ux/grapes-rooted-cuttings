// POST /api/scroll: one anonymous record per visit from js/scroll-track.js
// (section names, seconds on page, button taps; no personal data), in Netlify Blobs.
// GET /api/scroll?days=2: how far visitors got down the page and where they left.
import { getStore } from "@netlify/blobs";
import { json } from "../lib/order.mjs";

// In page order (Dec 16: the order form sits right under the offer).
const SECTIONS = ["hero", "offer", "order-form", "rooted", "objections", "benefit1", "benefit2", "benefit3", "benefit4", "benefit5", "recipes", "customers", "policy", "reviews", "guide", "faq", "footer"];
const phDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const store = () => getStore("scroll-depth");

function sanitize(b) {
  const sid = String(b.sid || "").replace(/[^\w]/g, "").slice(0, 24);
  if (!sid) return null;
  const seen = (Array.isArray(b.seen) ? b.seen : []).filter((k) => SECTIONS.includes(k));
  const clicks = {};
  for (const [k, v] of Object.entries(b.clicks || {}).slice(0, 20)) {
    const key = String(k).replace(/[^\w:-]/g, "").slice(0, 40);
    if (key) clicks[key] = Math.min(50, Number(v) || 1);
  }
  return {
    sid, seen,
    deepest: SECTIONS.includes(b.deepest) ? b.deepest : seen[seen.length - 1] || "hero",
    sec: Math.min(3600, Math.max(0, Number(b.sec) || 0)),
    clicks,
    campaign: String(b.campaign || "").replace(/\D/g, "").slice(0, 25),
    w: Math.min(5000, Number(b.w) || 0),
    at: new Date().toISOString(),
  };
}

export default async (req) => {
  if (req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json(400, { ok: false }); }
    const r = sanitize(b);
    if (!r) return json(400, { ok: false });
    await store().setJSON(`${phDay()}/${r.sid}`, r);
    return json(200, { ok: true });
  }
  const url = new URL(req.url);
  const days = Math.min(14, Math.max(1, Number(url.searchParams.get("days")) || 2));
  const visits = [];
  for (let i = 0; i < days; i++) {
    const { blobs } = await store().list({ prefix: phDay(Date.now() - i * 86400e3) + "/" });
    for (const { key } of blobs) {
      const r = await store().get(key, { type: "json" });
      if (r) visits.push(r);
    }
  }
  const n = visits.length;
  const pct = (x) => (n ? Math.round((100 * x) / n) + "%" : "0%");
  const reached = {}, leftAt = {}, clicks = {};
  for (const k of SECTIONS) { reached[k] = 0; leftAt[k] = 0; }
  for (const v of visits) {
    const di = SECTIONS.indexOf(v.deepest);
    SECTIONS.forEach((k, i) => { if (i <= di || v.seen.includes(k)) reached[k]++; });
    leftAt[v.deepest] = (leftAt[v.deepest] || 0) + 1;
    for (const [k, c] of Object.entries(v.clicks)) clicks[k] = (clicks[k] || 0) + c;
  }
  const secs = visits.map((v) => v.sec).sort((a, b) => a - b);
  return json(200, {
    days, visits: n,
    left_within_10s: pct(visits.filter((v) => v.sec < 10).length),
    median_seconds: secs.length ? secs[Math.floor(secs.length / 2)] : 0,
    reached: Object.fromEntries(SECTIONS.map((k) => [k, `${reached[k]} (${pct(reached[k])})`])),
    deepest_section_when_left: Object.fromEntries(SECTIONS.map((k) => [k, leftAt[k]])),
    button_taps: clicks,
  });
};

export const config = { path: "/api/scroll" };
