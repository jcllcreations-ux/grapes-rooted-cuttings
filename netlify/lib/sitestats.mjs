// Counts for the live dashboard (/live.html): one tiny record per site order
// or abandoned-form draft, by Manila day, in Netlify Blobs "site-orders".
// No names or numbers: only the Pancake id, the kind, the pack total and the time.
// Never throws: a failure here must not touch the order.
import { getStore } from "@netlify/blobs";

export const phDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);

export async function noteSiteOrder(kind, id, total, extra = {}) {
  try {
    if (!id) return;
    await getStore("site-orders").setJSON(`${phDay()}/${kind}-${id}`, { kind, id, total: Number(total) || 0, at: new Date().toISOString(), ...extra });
  } catch (err) {
    console.warn("site stats skipped", err.message);
  }
}
