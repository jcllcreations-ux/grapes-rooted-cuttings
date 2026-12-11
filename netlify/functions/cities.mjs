// GET /api/cities: every city/municipality in the Philippines with its
// province, using Pancake's own ids, for the order form's address search.
// Built once from Pancake (1 + ~82 calls), kept in Netlify Blobs for 7 days
// and cached at Netlify's edge, so visitors never wait on Pancake.
import { getStore } from "@netlify/blobs";
import { geo } from "../lib/pancake.mjs";
import { json } from "../lib/order.mjs";

const KEY = "cities-v1";
const MAX_AGE = 7 * 86400e3;
const name = (r) => (r.name_en || r.name || "").replace(/-/g, " ").trim();

async function build() {
  const provinces = (await geo.provinces()).data || [];
  const rows = [];
  const queue = [...provinces];
  async function worker() {
    while (queue.length) {
      const p = queue.shift();
      let ds = [];
      for (let i = 0; i < 3; i++) {
        try { ds = (await geo.districts(p.id)).data || []; break; } catch { await new Promise((r) => setTimeout(r, 400)); }
      }
      for (const d of ds) rows.push([p.id, name(p), d.id, name(d)]);
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker));
  rows.sort((a, b) => a[3].localeCompare(b[3]));
  return { built: new Date().toISOString(), provinces: provinces.length, rows };
}

export default async (req) => {
  const store = getStore("geo-index");
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  let idx = refresh ? null : await store.get(KEY, { type: "json" }).catch(() => null);
  if (!idx || Date.now() - Date.parse(idx.built) > MAX_AGE) {
    try {
      const fresh = await build();
      if (fresh.rows.length > 1000) {
        idx = fresh;
        await store.setJSON(KEY, idx);
      } else if (!idx) {
        return json(502, { ok: false, rows: [] });
      }
    } catch (err) {
      console.error("cities build failed", err.message);
      if (!idx) return json(502, { ok: false, rows: [] });
    }
  }
  return json(200, { ok: true, built: idx.built, rows: idx.rows }, {
    "Cache-Control": "public, max-age=86400",
    "Netlify-CDN-Cache-Control": "public, durable, max-age=86400, stale-while-revalidate=604800",
  });
};

export const config = { path: "/api/cities" };
