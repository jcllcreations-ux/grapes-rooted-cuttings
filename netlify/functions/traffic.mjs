// GET /api/traffic: live visitors and bounce rate for growerhubcollector.shop (grapes).
// Reads the anonymous records kept by /api/live (pings) and /api/scroll
// (one record per visit when it ends). No personal data.
//
// Bounce = a visit that ended in under 10 seconds with no button tap
// (the usual "not engaged" rule). "Left at top" = never scrolled past the
// first section. The warning compares the last 2 hours with the 3 days before.
import { getStore } from "@netlify/blobs";
import { json } from "../lib/order.mjs";

const phDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const LIVE_MIN = 2;          // a visitor pinged in the last 2 minutes counts as on the site now
const MIN_VISITS = 10;       // fewer finished visits than this: too few to judge
const HIGH = 60;             // bounce rate this high or more is abnormal on its own
const JUMP_WARN = 10, JUMP_BAD = 20; // points above the 3-day normal

// Reads every record of one day. Thousands of visits a day means thousands of
// blob reads, so they run 48 at a time instead of all at once (all at once made
// the function fail once traffic passed ~1,500 visits a day).
async function readDay(name, day) {
  const store = getStore(name);
  const { blobs } = await store.list({ prefix: day + "/" });
  const rows = new Array(blobs.length);
  let next = 0;
  const worker = async () => {
    while (next < blobs.length) {
      const i = next++;
      rows[i] = await store.get(blobs[i].key, { type: "json" }).catch(() => null);
    }
  };
  await Promise.all(Array.from({ length: Math.min(48, blobs.length) }, worker));
  return rows.map((r, i) => (r ? { ...r, sid: r.sid || blobs[i].key.split("/")[1] } : null)).filter(Boolean);
}

// A finished day never changes, so its bounce numbers are worked out once and
// kept. At most one missing day is worked out per request, so no single call
// has to read several days of visits.
async function pastBounce(days) {
  const cache = getStore("traffic-cache");
  const hits = await Promise.all(days.map((d) => cache.get("bounce/" + d, { type: "json" }).catch(() => null)));
  const miss = hits.findIndex((h) => !h);
  if (miss >= 0) {
    const vs = await readDay("scroll-depth", days[miss]);
    hits[miss] = { n: vs.length, bounced: vs.filter(bounced).length };
    await cache.setJSON("bounce/" + days[miss], hits[miss]).catch(() => {});
  }
  return hits.filter(Boolean);
}

const bounced = (v) => v.sec < 10 && !Object.keys(v.clicks || {}).length;
const rate = (vs, f) => (vs.length ? Math.round((100 * vs.filter(f).length) / vs.length) : null);

export default async (req) => {
  const now = Date.now();
  const today = phDay(now), yday = phDay(now - 86400e3);
  const past = [1, 2, 3].map((i) => phDay(now - i * 86400e3));
  // Minutes since Manila midnight: yesterday's records only matter just after midnight.
  const minsToday = ((now + 8 * 3600e3) % 86400e3) / 60e3;
  const none = async () => [];
  const [formT, ordT, pingsT, pingsY, endsT, endsY, basePast] = await Promise.all([
    readDay("form-funnel", today), readDay("site-orders", today),
    readDay("live-visits", today), minsToday < 65 ? readDay("live-visits", yday) : none(),
    readDay("scroll-depth", today), minsToday < 125 ? readDay("scroll-depth", yday) : none(),
    pastBounce(past),
  ]);
  const ago = (iso) => (now - Date.parse(iso)) / 60e3;
  const pings = [...pingsT, ...pingsY];
  const liveNow = pings.filter((p) => ago(p.last) <= LIVE_MIN).length;

  // Visits today: every visit id seen by either tracker today.
  const sidsToday = new Set([...pingsT.map((p) => p.sid), ...endsT.map((v) => v.sid)]);

  // Orders and drafts that came through this site today (from /api/order and /api/abandoned).
  const ordersToday = ordT.filter((o) => o.kind === "order");
  const draftsToday = ordT.filter((o) => o.kind === "draft");
  const salesToday = ordersToday.reduce((s, o) => s + (o.total || 0), 0);
  // Form: who started, where they stopped (first empty field), who sent it.
  const F = ["name", "phone", "province_id", "district_id", "commune_id", "address"];
  const FL = { name: "Pangalan", phone: "Number", province_id: "Province", district_id: "City", commune_id: "Barangay", address: "Address" };
  const stopAt = (r) => (r.submits && !Object.keys(r.errors || {}).length ? "sent" : !r.phone_ok && r.filled?.phone ? "phone" : F.find((f) => !r.filled?.[f]) || "sent");
  const formStops = {};
  for (const r of formT) { const k = stopAt(r); formStops[k] = (formStops[k] || 0) + 1; }
  // Sections: share of today's finished visits that reached each one, in page order.
  const SECTIONS = ["hero", "offer", "order-form", "rooted", "objections", "benefit1", "benefit2", "benefit3", "benefit4", "benefit5", "recipes", "customers", "policy", "reviews", "guide", "faq", "footer"];
  const reach = SECTIONS.map((k) => {
    const i = SECTIONS.indexOf(k);
    const n = endsT.filter((v) => SECTIONS.indexOf(v.deepest) >= i || (v.seen || []).includes(k)).length;
    return { section: k, visits: n, pct: endsT.length ? Math.round((100 * n) / endsT.length) : null };
  });
  const taps = {};
  for (const v of endsT) for (const [k, c] of Object.entries(v.clicks || {})) taps[k] = (taps[k] || 0) + c;
  const visitsN = sidsToday.size;
  const startedLastHour = pings.filter((p) => ago(p.first) <= 60).length;
  const ended2h = [...endsT, ...endsY].filter((v) => ago(v.at) <= 120);
  const baseN = basePast.reduce((t, d) => t + d.n, 0), baseB = basePast.reduce((t, d) => t + d.bounced, 0);

  const b2h = rate(ended2h, bounced), bToday = rate(endsT, bounced), bBase = baseN ? Math.round((100 * baseB) / baseN) : null;
  let level = "ok", note = "";
  if (ended2h.length >= MIN_VISITS && b2h != null) {
    const jump = bBase == null ? 0 : b2h - bBase;
    if (b2h >= HIGH || jump >= JUMP_BAD) { level = "bad"; note = `Bounce rate ${b2h}% in the last 2 hours (normal ${bBase ?? "—"}%).`; }
    else if (jump >= JUMP_WARN) { level = "warn"; note = `Bounce rate ${b2h}% in the last 2 hours, above the normal ${bBase}%.`; }
  }
  const secs = endsT.map((v) => v.sec).sort((a, b) => a - b);
  return json(200, {
    at: new Date(now).toISOString(),
    live_now: liveNow,
    visits_today: sidsToday.size,
    visits_last_hour: startedLastHour,
    finished_visits_today: endsT.length,
    bounce_rate_today: bToday,
    bounce_rate_2h: b2h,
    finished_visits_2h: ended2h.length,
    bounce_rate_normal: bBase,
    normal_based_on: baseN,
    left_at_top_today: rate(endsT, (v) => !v.deepest || v.deepest === "hero"),
    median_seconds_today: secs.length ? secs[Math.floor(secs.length / 2)] : null,
    orders_today: ordersToday.length,
    sales_today: salesToday,
    drafts_today: draftsToday.length,
    conversion_today: visitsN ? Math.round((1000 * ordersToday.length) / visitsN) / 10 : null,
    form_starts_today: formT.length,
    form_start_rate_today: visitsN ? Math.round((100 * formT.length) / visitsN) : null,
    form_stops_today: Object.fromEntries(["sent", ...F].map((k) => [k === "sent" ? "Nag-submit" : "Huminto sa " + FL[k], formStops[k] || 0])),
    sections_reached_today: reach,
    exit_popup_today: { shown: taps["exit:OfferShown"] || 0, accepted: taps["exit:OfferAccepted"] || 0, declined: taps["exit:OfferDeclined"] || 0, left_number: taps["exit:PhoneLeft"] || 0 },
    taps_today: taps,
    alert_level: level,
    alert_text: note,
    rules: `Bounce = left in under 10 s with no button tap. Warning when the last 2 hours (at least ${MIN_VISITS} visits) are ${JUMP_WARN}+ points above the 3-day normal; serious at ${JUMP_BAD}+ points or ${HIGH}%+.`,
  }, { "Netlify-CDN-Cache-Control": "public, max-age=60" });
};

export const config = { path: "/api/traffic" };
