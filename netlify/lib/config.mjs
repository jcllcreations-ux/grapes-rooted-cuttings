// Settings for the order flow. Secrets come only from Netlify environment
// variables (Site configuration > Environment variables); never commit them.

const env = (name, fallback) => {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
};

export const config = {
  pancake: {
    apiBase: env("PANCAKE_API_BASE", "https://pos.pages.fm/api/v1"),
    apiKey: env("PANCAKE_API_KEY", ""), // secret
    shopId: env("PANCAKE_SHOP_ID", "860015689"), // Project-Dominator (GRAPES)
    warehouseId: env("PANCAKE_WAREHOUSE_ID", "2f346297-41c6-4cc9-aa2a-e85de041f1a0"), // GRAPES VINES
    orderSourceId: env("PANCAKE_ORDER_SOURCE_ID", "615040978"), // Pancake "Order source" column: "Website"
    orderSourceAccount: env("PANCAKE_ORDER_SOURCE_ACCOUNT", "1037571"), // sub-source: "🌐 || GC || Vineyard Delight || Netlify LP"
  },
  // The packs this page sells, keyed by the form's checkbox value. Prices are
  // set here, on the server, never taken from the browser. Ids and prices are
  // the same Pancake products the Webcake page uses (5pcs ₱498 already
  // includes the ₱49 shipping, exactly like the Webcake orders).
  products: {
    p5: {
      // Since the 10pcs promo the ₱498 pack sends 10 pcs. The Pancake item is
      // still named "BUY 5PCS - 498", so the note tells the warehouse.
      name: "BUY 10PCS - ₱449",
      label: "BUY 10PCS - ₱399 + Shipping Fee (₱50) COD (₱449)",
      pcs: 10,
      oldPcs: 5,
      pcsFrom: "2099-01-01T00:00:00Z", // set to the go-live time when published
      warehouseNote: "📦 10 PCS ANG IPADALA (₱449 promo: ₱399 + ₱50 shipping) - ang item sa Pancake ay 'BUY 5PCS - 498' pa, pero 10 pcs na ang laman at ₱449 ang singil.",
      productId: "e0ab817a-10fb-421d-80a2-c272fb86040d",
      variationId: "a17c0243-7799-4fd2-b263-859e2f39c83d",
      price: 449,
      listPrice: 498, // the Pancake variation's own price; the ₱49 gap is sent as a discount
    },
    p15: {
      name: "BUY 15PCS - ₱698",
      label: "BUY 15PCS - ₱698 Free Shipping COD",
      productId: "ef86def5-471e-4993-9282-98f45a6f1e59",
      variationId: "89b7b27a-2194-4a07-a7f7-cc26558d98d3",
      price: 698,
    },
    p20: {
      name: "BUY 20PCS - ₱699",
      label: "BUY 20PCS - ₱699 Free Shipping COD",
      productId: "2463e15b-8080-41c9-b46d-7c299ef4d297",
      variationId: "ed30d1c3-dc51-4e16-9548-965511591501",
      price: 699,
    },
    p25: {
      name: "BUY 25PCS - ₱898",
      label: "BUY 25PCS - ₱898 Free Shipping COD",
      productId: "d46c3f31-de5b-4faf-9ca4-09d10ae8b1b6",
      variationId: "9d73335a-92b0-4aa9-8e47-d219a4cef170",
      price: 898,
    },
    p35: {
      name: "BUY 35PCS - ₱998",
      label: "BUY 35PCS - ₱998 Free Shipping COD",
      productId: "72eab233-82f3-4a7a-8b2c-325a07e0cdc0",
      variationId: "38897745-d618-4b6e-b559-8af84bdba1b2",
      price: 998,
    },
  },
  meta: {
    pixelId: env("META_PIXEL_ID", "1508683817645325"), // same pixel as the Webcake page
    capiToken: env("META_CAPI_TOKEN", ""), // secret
    graphVersion: env("META_GRAPH_VERSION", "v22.0"),
    testEventCode: env("META_TEST_EVENT_CODE", ""), // optional, for Events Manager testing
  },
};
