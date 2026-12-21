// Real-time "may bagong order" email to the owner, sent through Resend
// (https://resend.com). Off until both env vars are set in Netlify:
//   RESEND_API_KEY  - the Resend API key (pasted by the owner, never committed)
//   NOTIFY_EMAIL    - where to send (kept in Netlify, not in this public repo)
// Never throws and never waits more than 4 s: a mail problem must not touch the order.
const KEY = () => process.env.RESEND_API_KEY || "";
const TO = () => (process.env.NOTIFY_EMAIL || "").split(",").map((s) => s.trim()).filter(Boolean);
// Turned OFF Dec 21 2026 on the owner's request. Set to true to send order emails again.
const ORDER_EMAIL_ON = false;
export const notifyReady = () => ORDER_EMAIL_ON && Boolean(KEY() && TO().length);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const peso = (n) => "₱" + Number(n || 0).toLocaleString("en-PH");

export async function emailNewOrder({ id, total, value, chosen = [], draftUsed = false, test = false }) {
  if (!notifyReady()) return { sent: false, reason: ORDER_EMAIL_ON ? "not set up" : "turned off" };
  const packs = chosen.map((p) => p.name).join(", ") || "-";
  const place = [value.communeName, value.districtName, value.provinceName].filter(Boolean).join(", ");
  const time = new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
  const rows = [
    ["Order #", id || "-"],
    ["Pack", packs],
    ["Total (COD)", peso(total)],
    ["Pangalan", value.name],
    ["Phone", value.phone],
    ["Address", [value.address, place].filter(Boolean).join(" · ")],
    ["Oras", time],
    value.exitOffer ? ["Exit offer", "+3 libreng cuttings"] : null,
    value.addrUnverified ? ["⚠", "I-confirm ang city/barangay"] : null,
    draftUsed ? ["Note", "Dating abandoned form, natapos na"] : null,
  ].filter(Boolean);
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1a1a1a">
<h2 style="margin:0 0 12px;color:#2f6b2a">🍇 ${test ? "[TEST] " : ""}May bagong order sa website!</h2>
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#666">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("")}</table>
<p style="color:#888;font-size:13px">growerhubcollector.shop · nasa Pancake na ang order na ito.</p></div>`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM || "Grapes Website <onboarding@resend.dev>",
        to: TO(),
        subject: `${test ? "[TEST] " : ""}🍇 Bagong order: ${packs} · ${peso(total)} · ${value.name || ""}`.slice(0, 180),
        html,
      }),
    });
    if (!r.ok) {
      const body = (await r.text()).slice(0, 300);
      console.warn("order email failed", r.status, body);
      return { sent: false, status: r.status, body };
    }
    return { sent: true };
  } catch (err) {
    console.warn("order email skipped", err.message);
    return { sent: false, reason: err.message };
  } finally {
    clearTimeout(timer);
  }
}
