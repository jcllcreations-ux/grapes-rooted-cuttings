// GET /api/health: says which settings are present (never their values),
// so setup can be checked without opening the Netlify dashboard.
import { config as app } from "../lib/config.mjs";
import { json } from "../lib/order.mjs";
import { notifyReady } from "../lib/notify.mjs";

export default async () =>
  json(200, {
    ok: true,
    pancake_key_set: Boolean(app.pancake.apiKey),
    meta_capi_token_set: Boolean(app.meta.capiToken),
    meta_pages_token_set: Boolean(process.env.META_PAGES_TOKEN),
    order_email_set: notifyReady(),
  }, { "Cache-Control": "no-store" });

export const config = { path: "/api/health" };
