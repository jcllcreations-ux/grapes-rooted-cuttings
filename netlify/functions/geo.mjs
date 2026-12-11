// GET /api/geo?level=province
// GET /api/geo?level=district&province_id=63_219
// GET /api/geo?level=commune&province_id=63_219&district_id=63_2196831
// Pancake's own address ids, cached at Netlify's edge for a day.
import { geo } from "../lib/pancake.mjs";
import { json } from "../lib/order.mjs";

const id = (v) => String(v || "").replace(/[^\w]/g, "").slice(0, 30);

const pick = (rows) =>
  (Array.isArray(rows) ? rows : [])
    .map((r) => ({ id: r.id, name: (r.name_en || r.name || "").replace(/-/g, " ") }))
    .sort((a, b) => a.name.localeCompare(b.name));

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const level = q.get("level");
  try {
    let res;
    if (level === "province") res = await geo.provinces();
    else if (level === "district" && id(q.get("province_id"))) res = await geo.districts(id(q.get("province_id")));
    else if (level === "commune" && id(q.get("province_id")) && id(q.get("district_id")))
      res = await geo.communes(id(q.get("province_id")), id(q.get("district_id")));
    else return json(400, { ok: false, error: "Bad level or missing id" });

    return json(200, { ok: true, items: pick(res.data) }, {
      "Cache-Control": "public, max-age=3600",
      "Netlify-CDN-Cache-Control": "public, durable, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (err) {
    console.error("Geo failed", err.message, JSON.stringify(err.body || {}).slice(0, 300));
    // Status only, never the key: helps tell a missing key from a Pancake error.
    return json(502, { ok: false, items: [], upstream_status: err.status || null, reason: err.status === 500 && !err.body ? err.message : undefined });
  }
};

export const config = { path: "/api/geo" };
