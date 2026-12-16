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

async function readDay(name, day) {
  const store = getStore(name);
  const { blobs } = await store.list({ prefix: day + "/" });
  const rows = await Promise.all(blobs.map(({ key }) => store.get(key, { type: "json" }).catch(() => null)));
  return rows.filter(Boolean).map((r, i) => ({ ...r, sid: r.sid || blobs[i].key.split("/")[1] }));
}

const bounced = (v) => v.sec < 10 && !Object.keys(v.clicks || {}).length;
const rate = (vs, f) => (vs.length ? Math.round((100 * vs.filter(f).length) / vs.length) : null);

export default async (req) => {
  const now = Date.now();
  const today = phDay(now), yday = phDay(now - 86400e3);
  const past = [1, 2, 3].map((i) => phDay(now - i * 86400e3));
  const [pingsT, pingsY, endsT, ...endsPast] = await Promise.all([
    readDay("live-visits", today), readDay("live-visits", yday), readDay("scroll-depth", today),
    ...past.map((d) => readDay("scroll-depth", d)),
  ]);
  const ago = (iso) => (now - Date.parse(iso)) / 60e3;
  const pings = [...pingsT, ...pingsY];
  const liveNow = pings.filter((p) => ago(p.last) <= LIVE_MIN).length;

  // Visits today: every visit id seen by either tracker today.
  const sidsToday = new Set([...pingsT.map((p) => p.sid), ...endsT.map((v) => v.sid)]);
  const startedLastHour = pings.filter((p) => ago(p.first) <= 60).length;
  const ended2h = [...endsT, ...(endsPast[0] || [])].filter((v) => ago(v.at) <= 120);
  const base = endsPast.flat();

  const b2h = rate(ended2h, bounced), bToday = rate(endsT, bounced), bBase = rate(base, bounced);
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
    normal_based_on: base.length,
    left_at_top_today: rate(endsT, (v) => !v.deepest || v.deepest === "hero"),
    median_seconds_today: secs.length ? secs[Math.floor(secs.length / 2)] : null,
    alert_level: level,
    alert_text: note,
    rules: `Bounce = left in under 10 s with no button tap. Warning when the last 2 hours (at least ${MIN_VISITS} visits) are ${JUMP_WARN}+ points above the 3-day normal; serious at ${JUMP_BAD}+ points or ${HIGH}%+.`,
  });
};

export const config = { path: "/api/traffic" };
