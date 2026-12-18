// GET /api/notify-test: sends one sample "[TEST] bagong order" email so the
// owner can check the notice. Works only on deploy previews (not the live
// site), so nobody can use it to flood the inbox.
import { emailNewOrder, notifyReady } from "../lib/notify.mjs";
import { json } from "../lib/order.mjs";

export default async () => {
  if (process.env.CONTEXT === "production") return json(404, { ok: false });
  if (!notifyReady()) return json(200, { ok: false, error: "RESEND_API_KEY o NOTIFY_EMAIL ay wala pa sa Netlify" });
  const r = await emailNewOrder({
    id: "TEST-0001",
    total: 449,
    value: { name: "Juan Dela Cruz (sample)", phone: "09170000000", address: "Blk 1 Lot 2 Sample St", communeName: "San Isidro", districtName: "Lipa City", provinceName: "Batangas" },
    chosen: [{ name: "BUY 10PCS - ₱449" }],
    test: true,
  });
  return json(200, { ok: r.sent, ...r }, { "Cache-Control": "no-store" });
};

export const config = { path: "/api/notify-test" };
