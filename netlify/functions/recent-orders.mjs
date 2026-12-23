// GET /api/recent-orders: REAL recent orders for the "kaka-order lang" pop-up,
// plus how many real orders came in today (Manila time) for the top bar.
// Only a first name + last initial, a city/province, the pack and the order
// time leave the server: never phone numbers, full names or addresses.
// Abandoned forms (₱0, no items; Webcake's abandoned flag is NOT used because
// it is also set on some real orders), removed/canceled/returned and test orders are skipped.
// Cached at Netlify's edge for 5 minutes, so Pancake is called rarely.
import { orders } from "../lib/pancake.mjs";
import { json } from "../lib/order.mjs";
import { config as site } from "../lib/config.mjs";
import { stock } from "../lib/stock.mjs";

const WINDOW_HOURS = 48;
const MAX_ITEMS = 10;
const PAGE_SIZE = 100;
const PAGES_AT_ONCE = 5; // read side by side: one by one took 10 s by Dec 23
const MAX_PAGES = 60; // every order since the stock count must be read, or stock_left goes back up
const EXCLUDED_STATUS = new Set([4, 5, 6, 7, 15]); // returning, returned, canceled, removed
const TEST_ORDER_IDS = new Set([11162]);
// Pieces in a pack at order time t (the ₱498 pack went from 5 to 10 pcs).
const PACK_BY_VARIATION_OBJ = Object.fromEntries(
  Object.entries(site.products).map(([k, p]) => [p.variationId, p])
);
const pcsOf = (variationId, t) => {
  const p = PACK_BY_VARIATION_OBJ[variationId];
  if (!p) return 0;
  const key = Object.keys(site.products).find((k) => site.products[k] === p);
  const now = p.pcs || Number(key.slice(1));
  return p.oldPcs && p.pcsFrom && t < Date.parse(p.pcsFrom) ? p.oldPcs : now;
};

const title = (t) =>
  String(t || "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function shortName(full) {
  const parts = String(full || "").trim().split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, "")).filter(Boolean);
  const first = parts[0] || "";
  if (first.length < 2 || first.length > 14) return "";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  return title(first) + (last ? " " + last[0].toUpperCase() + "." : "");
}

function place(addr = {}) {
  const prov = title(addr.province_name);
  let city = title(addr.district_name);
  if (city && prov && city.startsWith(prov + " ") && !/^city$/i.test(city.slice(prov.length + 1))) city = city.slice(prov.length + 1);
  if (city && prov && city.startsWith(prov + " ")) return city;
  if (city && prov && city !== prov) return `${city}, ${prov}`;
  return city || prov || "";
}

// One quick second try, so a short Pancake hiccup doesn't hide the counter.
const readPage = (page) => orders.recent(PAGE_SIZE, page).catch(() => orders.recent(PAGE_SIZE, page));

const isReal = (o) =>
  !EXCLUDED_STATUS.has(Number(o.status)) &&
  !TEST_ORDER_IDS.has(Number(o.id)) &&
  !/TEST ORDER|ABANDONED FORM/i.test(String(o.note || "")) &&
  Number(o.total_price) > 0 &&
  (o.items || []).length > 0;

export default async () => {
  const headers = {
    "Cache-Control": "public, max-age=60",
    "Netlify-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
  };
  try {
    // Manila midnight (UTC+8) in UTC ms.
    const now = Date.now();
    const manilaMidnight = Math.floor((now + 8 * 3600e3) / 86400e3) * 86400e3 - 8 * 3600e3;
    const cutoff = now - WINDOW_HOURS * 3600e3;
    const items = [];
    let today = 0, soldPcs = 0;
    const stockSince = stock.pcs && stock.since ? Date.parse(stock.since) : null;
    const stop = Math.min(manilaMidnight, stockSince || Infinity);
    const seen = new Set(); // a new order shifts the pages while we read: count each order once
    for (let first = 1; first <= MAX_PAGES; first += PAGES_AT_ONCE) {
      const pages = await Promise.all(Array.from({ length: PAGES_AT_ONCE }, (_, i) => readPage(first + i)));
      const lists = pages.map((d) => d.data || []);
      let oldest = Infinity;
      for (const o of lists.flat()) {
        if (seen.has(o.id)) continue;
        seen.add(o.id);
        const t = Date.parse(String(o.inserted_at || "").slice(0, 19) + "Z"); // Pancake times are UTC
        if (!t) continue;
        oldest = Math.min(oldest, t);
        if (!isReal(o)) continue;
        if (t >= manilaMidnight) today++;
        if (stockSince && t >= stockSince)
          for (const it of o.items || []) soldPcs += (stock.unit === "pcs" ? pcsOf(it.variation_id, t) : pcsOf(it.variation_id, t) ? 1 : 0) * (Number(it.quantity) || 1);
        if (items.length >= MAX_ITEMS || t < cutoff) continue;
        const name = shortName(o.bill_full_name || o.shipping_address?.full_name);
        const where = place(o.shipping_address || {});
        const pack = (o.items || []).map((it) => pcsOf(it.variation_id, t)).filter(Boolean).map((n) => n + " pcs")[0] || "rooted cuttings";
        if (!name || !where) continue;
        items.push({ name, place: where, pack, at: new Date(t).toISOString() });
      }
      if (lists.some((l) => l.length < PAGE_SIZE) || oldest < stop) break;
    }
    const left = stockSince ? Math.max(0, stock.pcs - soldPcs) : null;
    return json(200, { items, today, sold_batch: stockSince ? soldPcs : null, stock_left: left, stock_unit: stock.unit || "pcs", stock_low: left !== null && left < stock.lowAt }, headers);
  } catch (err) {
    console.error("recent-orders", err.message);
    return json(200, { items: [], today: 0 }, { "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "public, s-maxage=60" });
  }
};

export const config = { path: "/api/recent-orders" };
