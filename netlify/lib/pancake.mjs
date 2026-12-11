import { config } from "./config.mjs";

const { pancake } = config;

export class PancakeError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

function url(path, params = {}) {
  const u = new URL(pancake.apiBase.replace(/\/$/, "") + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, v);
  }
  u.searchParams.set("api_key", pancake.apiKey);
  return u;
}

async function call(method, path, { params, body } = {}) {
  if (!pancake.apiKey) throw new PancakeError("PANCAKE_API_KEY is not set", 500);
  const res = await fetch(url(path, params), {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  if (!res.ok || data.success === false) {
    throw new PancakeError(`Pancake ${method} ${path} failed (${res.status})`, res.status, data);
  }
  return data;
}

// Address lists (Pancake's own ids, so orders match its shipping data).
export const geo = {
  provinces: () => call("GET", "/geo/provinces", { params: { country_code: "63" } }),
  districts: (provinceId) => call("GET", "/geo/districts", { params: { province_id: provinceId } }),
  communes: (provinceId, districtId) =>
    call("GET", "/geo/communes", { params: { province_id: provinceId, district_id: districtId } }),
};

const shopPath = () => `/shops/${pancake.shopId}/orders`;

export const orders = {
  create: (order) => call("POST", shopPath(), { body: order }),
  update: (id, order) => call("PUT", `${shopPath()}/${encodeURIComponent(id)}`, { body: order }),
  // Newest orders for one phone number (removed/canceled ones are left out).
  byPhone: (phone, pageSize = 10) =>
    call("GET", shopPath(), { params: { search: phone, page_size: pageSize, page_number: 1, option_sort: "inserted_at_desc" } }),
  // Newest first. Pancake leaves removed/canceled orders out of this list.
  recent: (pageSize = 40, page = 1) =>
    call("GET", shopPath(), { params: { page_size: pageSize, page_number: page, option_sort: "inserted_at_desc" } }),
};
