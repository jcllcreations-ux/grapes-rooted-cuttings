import { createHash } from "node:crypto";
import { config } from "./config.mjs";

const sha = (v) => createHash("sha256").update(String(v).trim().toLowerCase()).digest("hex");

// Meta wants phone numbers as digits with country code: 639XXXXXXXXX.
const metaPhone = (phone09) => `63${phone09.slice(1)}`;

// Sends one Purchase event through the Conversions API. The browser pixel
// fires the same event with the same event_id, so Meta counts it once.
// Never throws: a tracking failure must not lose an order.
export async function sendPurchase({ value, eventId, eventSourceUrl, phone, name, cityName, provinceName, ip, userAgent, fbp, fbc, contentIds, test }) {
  const { meta } = config;
  if (!meta.capiToken || !meta.pixelId) return { skipped: "META_CAPI_TOKEN not set" };

  const [first, ...rest] = String(name || "").trim().split(/\s+/);
  const user_data = {
    ph: [sha(metaPhone(phone))],
    country: [sha("ph")],
    external_id: [sha(metaPhone(phone))],
  };
  if (first) user_data.fn = [sha(first)];
  if (rest.length) user_data.ln = [sha(rest.join(" "))];
  if (cityName) user_data.ct = [sha(cityName.replace(/[^a-z]/gi, ""))];
  if (provinceName) user_data.st = [sha(provinceName.replace(/[^a-z]/gi, ""))];
  if (ip) user_data.client_ip_address = ip;
  if (userAgent) user_data.client_user_agent = userAgent;
  if (fbp) user_data.fbp = fbp;
  if (fbc) user_data.fbc = fbc;

  const body = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        event_source_url: eventSourceUrl || undefined,
        user_data,
        custom_data: {
          currency: "PHP",
          value,
          content_ids: contentIds,
          content_type: "product",
          num_items: contentIds.length,
        },
      },
    ],
  };
  if (meta.testEventCode) body.test_event_code = meta.testEventCode;
  else if (test) body.test_event_code = "TEST_GRAPES_LP"; // shows only in Test Events, never in ad reporting

  try {
    const res = await fetch(
      `https://graph.facebook.com/${meta.graphVersion}/${meta.pixelId}/events?access_token=${encodeURIComponent(meta.capiToken)}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    );
    const out = await res.json().catch(() => ({}));
    if (!res.ok) console.error("CAPI error", res.status, JSON.stringify(out).slice(0, 500));
    return { ok: res.ok, events_received: out.events_received, error: res.ok ? undefined : out?.error?.message };
  } catch (err) {
    console.error("CAPI request failed", err.message);
    return { ok: false };
  }
}
