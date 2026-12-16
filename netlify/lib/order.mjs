import { config } from "./config.mjs";

// Accepts 09XXXXXXXXX, 639XXXXXXXXX or +639XXXXXXXXX; returns 09XXXXXXXXX or null.
export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/[^\d+]/g, "");
  const m = digits.match(/^(?:\+?63|0)(9\d{9})$/);
  return m ? `0${m[1]}` : null;
}

const clean = (v, max = 200) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"];

// Validates the browser's form data. Returns { errors, value }.
// Last-chance pop-up offers (public/js/exit-offer.js). Text goes in the note.
const EXIT_OFFERS = {
  bonus3: "🎁 EXIT OFFER: +3 LIBRENG rooted cuttings - IDAGDAG SA PACK",
};

export function parseForm(input, { partial = false } = {}) {
  const errors = {};
  const phone = normalizePhone(input.phone);
  if (!phone) errors.phone = "Ilagay ang tamang mobile number (09XXXXXXXXX).";

  const name = clean(input.name, 80);
  const address = clean(input.address, 250);
  const provinceId = clean(input.province_id, 40);
  const districtId = clean(input.district_id, 40);
  const communeId = clean(input.commune_id, 40);
  // The buyer pressed Order again without picking city/barangay from the list:
  // take the order anyway and let the confirmation call fix the address.
  const addrUnverified = String(input.addr_unverified || "") === "1";
  const cityText = clean(input.city_text, 120);

  if (!partial) {
    if (name.length < 2) errors.name = "Ilagay ang buong pangalan.";
    if (addrUnverified) {
      if ((address + " " + cityText).trim().length < 6) errors.address = "Ilagay ang buong address (street, barangay, city).";
    } else {
      if (!provinceId) errors.province_id = "Pumili ng province.";
      if (!districtId) errors.district_id = "Pumili ng city o municipality.";
      if (!communeId) errors.commune_id = "Pumili ng barangay.";
      if (address.length < 4) errors.address = "Ilagay ang house no., street at landmark.";
    }
  }

  // One or more packs (the form uses checkboxes, like the Webcake page).
  const raw = Array.isArray(input.packs) ? input.packs : String(input.packs || "").split(",");
  const packs = [...new Set(raw.map((k) => clean(k, 10).toLowerCase()).filter((k) => config.products[k]))];
  if (!packs.length && !partial) errors.packs = "Pumili ng pack (10, 15, 20, 25 o 35 pcs).";

  const utm = {};
  for (const k of UTM_KEYS) {
    const v = clean(input[k], 100);
    if (v) utm[k] = v;
  }

  return {
    errors,
    value: {
      name,
      phone,
      address: addrUnverified && cityText && !districtId ? clean(`${address}, ${cityText}`, 250) : address,
      provinceId,
      districtId,
      communeId,
      provinceName: clean(input.province_name, 80),
      districtName: clean(input.district_name, 80),
      communeName: clean(input.commune_name, 80),
      addrUnverified: addrUnverified && !(provinceId && districtId && communeId),
      cityText,
      packs,
      exitOffer: EXIT_OFFERS[clean(input.exit_offer, 20)] ? clean(input.exit_offer, 20) : "",
      utm,
      pageUrl: clean(input.page_url, 1000),
      eventId: clean(input.event_id, 64),
      // Test order (?test=1 on the page): tagged in Pancake, and the Purchase
      // goes to Meta only as a Test Event, so ad data stays clean.
      test: String(input.test || "") === "1",
      fbp: clean(input.fbp, 200),
      fbc: clean(input.fbc, 400),
    },
  };
}

// Builds the Pancake order body. Field names mirror the orders Webcake
// creates today (same products, prices, warehouse and p_utm_* fields), so the
// reports that match orders to ads keep working.
// An abandoned form is saved with no items (₱0), the same way Webcake saves
// its abandoned-cart leads, so "real order" counts that skip ₱0 stay right.
export function buildPancakeOrder(v, { abandoned = false } = {}) {
  const { pancake } = config;
  const chosen = v.packs.map((k) => config.products[k]);
  const total = abandoned ? 0 : chosen.reduce((s, p) => s + p.price, 0);
  const fromFacebook = /^(fb|facebook|ig|instagram|an|msg)$/i.test(v.utm.utm_source || "");

  const noteLines = [
    v.test ? "TEST ORDER (Netlify setup check) - HUWAG I-SHIP, i-cancel/delete" : "",
    !abandoned && v.addrUnverified ? "⚠ I-CONFIRM ANG CITY/BARANGAY SA TAWAG: hindi napili sa listahan ng customer." : "",
    v.cityText && !(v.provinceId && v.districtId) ? `city na tinype: ${v.cityText}` : "",
    abandoned ? "TAWAGAN AGAD - ABANDONED FORM: hindi natapos ang order sa landing page. I-call back para ma-confirm." : "",
    v.address ? `address: ${v.address}` : "",
    chosen.length ? `packs: [${chosen.map((p) => p.label).join(", ")}]` : "",
    ...(abandoned ? [] : chosen.map((p) => p.warehouseNote).filter(Boolean)),
    v.exitOffer ? EXIT_OFFERS[v.exitOffer] : "",
    abandoned && chosen.length ? `(napili pero hindi na-submit, total PHP ${chosen.reduce((s, p) => s + p.price, 0)})` : "",
    "Netlify landing page",
    v.eventId ? `event_id: ${v.eventId}` : "",
  ].filter(Boolean);

  const order = {
    bill_full_name: v.name || "(WALANG PANGALAN - abandoned form)",
    bill_phone_number: v.phone,
    shipping_address: {
      full_name: v.name || "(WALANG PANGALAN - abandoned form)",
      phone_number: v.phone,
      address: v.address,
      province_id: v.provinceId || undefined,
      district_id: v.districtId || undefined,
      commune_id: v.communeId || undefined,
      country_code: "63",
    },
    items: abandoned
      ? []
      : chosen.map((p) => ({
          product_id: p.productId,
          variation_id: p.variationId,
          quantity: 1,
          ...(p.listPrice && p.listPrice > p.price
            ? { retail_price: p.listPrice, discount_each_product: p.listPrice - p.price }
            : {}),
        })),
    warehouse_id: pancake.warehouseId,
    shipping_fee: 0,
    status: 0,
    is_abandoned_order: abandoned,
    note: noteLines.join("\n"),
    link: v.pageUrl || undefined,
    p_utm_source: v.utm.utm_source,
    p_utm_medium: v.utm.utm_medium,
    p_utm_campaign: v.utm.utm_campaign,
    p_utm_term: v.utm.utm_term,
    p_utm_content: v.utm.utm_content,
    p_utm_id: v.utm.utm_id,
    ads_source: fromFacebook ? "Facebook" : undefined,
  };
  if (pancake.orderSourceId) order.order_sources = pancake.orderSourceId;
  if (pancake.orderSourceAccount) order.account = pancake.orderSourceAccount;
  return { order, total, chosen };
}

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
