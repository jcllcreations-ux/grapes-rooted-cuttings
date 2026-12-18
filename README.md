# Grapes landing page (Netlify + Pancake POS)

A fast copy of the grape cuttings page (growerhubcollector.shop), built the same way as `grillsmith-lp`. Orders go straight into Pancake POS shop 860015689 "Project-Dominator (GRAPES)", with the same products, prices and warehouse the Webcake page uses, so fulfilment and the ad reports keep working.

## How it works

| Path | What it does |
| --- | --- |
| `public/index.html` | The page and order form. Built from `src/index.tpl.html` + `src/media.json` with `python3 build.py` (images and videos stay on Pancake's CDN). Videos load only when tapped |
| `public/thank-you.html` | Shown after an order. Fires the browser Purchase event once |
| `public/js/order-form.js` | Address search/dropdowns, validation, abandoned-form capture, submit |
| `public/js/pixel.js` | Meta Pixel 1508683817645325 (same as Webcake): PageView, ViewContent. The form adds InitiateCheckout |
| `/api/order` | Creates the order in Pancake (or completes an abandoned one), then sends Purchase to the Conversions API with the same event id |
| `/api/abandoned` | Saves a visitor who typed a valid phone but didn't submit, as a ₱0 order with no items (same as Webcake's abandoned-cart leads) |
| comment-watch (scheduled, every 20 min) | Reads new comments on the 11 grapes pages' posts and ad posts and hides bad ones (foul, spam, scam/peke, product complaints). Borderline ones stay visible and are listed. Rules in `netlify/lib/comments.mjs` |
| `/api/comment-report` | What the watch hid and was unsure about. `?run=1` runs it now, `&dry=1` lists without hiding |
| `/api/geo`, `/api/cities` | Pancake's own province, city and barangay lists, cached at Netlify's edge |

Packs and prices are set on the server in `netlify/lib/config.mjs` (5pcs ₱498 incl. ₱49 shipping, 15pcs ₱698, 20pcs ₱699, 25pcs ₱898, 35pcs ₱998). More than one pack can be ticked, like the Webcake form. Orders carry the ad's `utm_*` tags in Pancake's `p_utm_*` fields.

## Netlify setup

1. Netlify: **Add new site**, **Import an existing project**, **GitHub**, pick `grapes-rooted-cuttings`. Leave build settings as they are.
2. **Site configuration**, **Environment variables**. Type secret values yourself; never put them in this repo:

| Variable | Required | Value |
| --- | --- | --- |
| `PANCAKE_API_KEY` | Yes | API key for shop 860015689 (Pancake POS, Settings, Advanced/API) |
| `META_CAPI_TOKEN` | Recommended | Conversions API token for pixel 1508683817645325 (Events Manager, Settings, Conversions API) |
| `META_PAGES_TOKEN` | For the comment watch | Long-lived user token from the "Page Comment Guard" Meta app (`pages_show_list`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_content`, plus `pages_manage_ads` + `ads_management` for comments on ad posts). Page tokens made from it are cached and never expire. |
| `META_TEST_EVENT_CODE` | Only while testing | Test code from Events Manager's Test events tab |
| `PANCAKE_ORDER_SOURCE_ID` | Optional | A Pancake order source id, e.g. a "Netlify LP" source |

3. Redeploy after adding variables (**Deploys**, **Trigger deploy**).
4. Check `/api/health`: shows whether the keys are saved (true/false), never their values.

## Before sending ads here

- [ ] One test order: right pack, price, address and `p_utm_*` in Pancake. Then delete it.
- [ ] Purchase shows once (browser + server merged) in Events Manager Test events.
- [ ] Then point ads (or the domain) here. Not before.

## Order email
Every completed site order emails the owner in real time (netlify/lib/notify.mjs, Resend). Needs RESEND_API_KEY and NOTIFY_EMAIL in Netlify; /api/health shows order_email_set. /api/notify-test sends a sample on deploy previews only.
