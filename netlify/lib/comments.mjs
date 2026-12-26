import { REPLIES } from "./replies.mjs";
import { createHash } from "node:crypto";
// Comment watch: reads new comments on the grapes pages' posts AND ad posts
// through the Graph API and hides bad ones (hide only, never delete).
// Rules come from the owner (Dec 18 2026): hide foul words, spam/competitors,
// scam/budol/peke accusations and complaints about the product. Normal
// questions and praise stay. Anything borderline is kept and listed as
// "unsure" for the owner to decide.
import { getStore } from "@netlify/blobs";

const env = (n, f) => (process.env[n] === undefined || process.env[n] === "" ? f : process.env[n]);

// The 11 grapes pages (ids from Meta). Override with WATCH_PAGE_IDS="id,id".
export const PAGES = {
  "113480615187720": "Vineyard Delight",
  "148886481632493": "Farmacia Agriph",
  "107516355695784": "Grape Vines PH",
  "1584334544765441": "Grape Hub PH",
  "1480648608467602": "Verdant Haven",
  "1556135477579087": "VineCraft PH",
  "996923706838329": "Green Haven Farm",
  "179532548571328": "Farm Yard Ph",
  "126916273847699": "Farmer Crops",
  "190068747530714": "Organikong Sakahan",
  "108241752320540": "Buhay Bukid",
};

// Used-oil kalan pages (owner asked Dec 19 2026): REPORT ONLY. Nothing is hidden
// here; comments the rules flag are listed for the owner's OK ("would_hide").
export const REPORT_PAGES = {
  // "Used Oil Kalan Pagawaan Supplier" (1462447443621680) left the token on Dec 24
  // (#10 no access); if access returns, the name match below picks it up again.
  "135568259633278": "Home Store Ph",
  // Owner's other pages (Dec 26: "lahat ng lumang pages at bagong"), by id: me/accounts does not list them.
  "104291722773907": "Alingatong Corn Herbal Tea",
  "107847565751149": "Mulberry Growers Davao",
  "108723601255788": "Herbal Extract LFN Depo",
  "112777905252516": "Red Alingatong Coffee Tea",
  "118120484581900": "Kasoy Aid - Warts Remover",
  "129602260232259": "Aliyah Store",
  "192750307245587": "Kapayas Binhi Farm",
  "201615493038146": "Handy Shave PH",
  "213073001886523": "Mulberry Growers PH",
  "229656620220645": "Wall Space Harmony Organizer",
};
// GrillSmith pages (owner asked Dec 19 2026), also REPORT ONLY: every page the
// token manages whose name matches, so new GrillSmith pages are picked up too.
// GrillSmith pages and the BlazeFor grill page (owner OK Dec 22), matched by name.
// Dec 25 (owner): also every new kalan / RaketStov / stainless stove page the token manages.
// Dec 26 (owner): EVERY page the token manages, old and new, is watched (comments and
// messages), so new pages are picked up by themselves. Same rules as the Kalan pages.
const REPORT_NAME = /./;
// Pages the owner dropped: never watched.
const EXCLUDE = new Set(["107516355695784"]); // Grape Vines PH (owner, Dec 20)
// Pages where the bot only LISTS bad comments (never hides). Empty now: BlazeFor auto-hides (owner, Dec 22 7 PM).
const LIST_ONLY_NAME = /$^/;

const GRAPH = () => `https://graph.facebook.com/${env("META_GRAPH_VERSION", "v22.0")}`;
// A token that can manage the pages: a long-lived user token (Graph API
// Explorer + "Extend") or a System User token, with pages_show_list,
// pages_read_engagement, pages_manage_engagement, pages_read_user_content.
const USER_TOKEN = () => env("META_PAGES_TOKEN", "");

// Clear cases: hidden right away.
const HIDE = new RegExp(
  [
    // foul words
    "putang ?ina", "tang ?ina", "\\bputa\\b", "\\bpota\\b", "\\bgago\\b", "\\bgaga\\b", "\\btanga\\b", "\\bbobo\\b",
    "\\bulol\\b", "tarantado", "\\bleche\\b", "\\bkupal\\b", "pakyu", "inutil", "bwisit", "\\bfuck", "\\bshit\\b", "bullshit",
    // scam / fake accusations
    "\\bscam", "budol", "\\bpeke\\b", "\\bfake\\b", "manloloko", "nanloko", "niloko", "\\bmodus\\b", "estafa",
    "sinungaling", "kasinungalingan", "hindi totoo", "hindi tutoo", "di totoo", "d totoo", "ereport", "ireport",
    "wag kayo maniwala", "huwag kayo maniwala", "magnegosyo kayo ng tama",
    // product complaints
    "patay", "namatay", "\\btuyo", "tuyot", "dry stem", "walang ugat", "wlang ugat", "wala namang ugat", "walang buhay",
    "bulok", "hindi tumubo", "di tumubo", "hindi dumating", "di dumating", "d dumating", "\\bsira\\b", "palpak", "sablay",
    "panget", "pangit", "sayang pera", "sayang lang", "nagsisi", "wag kayo bumili", "huwag bumili", "wag bumili",
    "di worth it", "not worth", "\\brefund", "kalunos", "kalonos", "pangatong",
    // spam / competitors
    "pm me", "check my page", "mas mura dito", "bit\\.ly",
  ].join("|"),
  "i",
);

// Borderline: kept visible, listed for the owner.
const UNSURE = new RegExp(
  [
    "\\bmahal\\b", "overprice", "wala pa", "kailan darating", "matagal", "\\bdelay", "\\blate\\b", "\\bingat",
    "totoo ba", "legit ba", "legit po ba", "reklamo", "palitan", "replace", "\\bwag\\b", "huwag", "di na", "hindi na",
    "galit", "disappoint", "nakakadismaya", "kawawa", "ibalik", "\\bpera\\b", "sana all",
  ].join("|"),
  "i",
);

export const classify = (text) => (HIDE.test(text) ? "hide" : UNSURE.test(text) ? "unsure" : "ok");

// Extra complaint words for the kalan (stove) and grill products.
const KALAN_FLAG = new RegExp(
  [
    "hindi gumagana", "di gumagana", "d gumagana", "ayaw gumana", "ayaw umapoy", "walang apoy", "mahina ang apoy",
    "mausok", "umuusok", "\\bsumabog", "\\bsunog", "nasunog", "delikado", "\\btumatagas", "\\btagas", "\\bleak",
    "kalawang", "kinakalawang", "\\bbutas", "manipis", "\\bbasag", "\\bnabasag", "\\bdepekto", "\\bdefect",
    "out of quality", "low quality", "poor quality", "mababang kalidad", "marupok", "nabali", "natanggal", "kulang",
    "iba ang dumating", "iba dumating", "beware",
  ].join("|"),
  "i",
);
export const classifyKalan = (text) => (KALAN_FLAG.test(text) ? "hide" : classify(text));

export async function graph(path, params = {}, method = "GET") {
  const url = new URL(`${GRAPH()}/${path}`);
  const opts = { method };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else opts.body = new URLSearchParams(params);
  // A slow Graph call must not hold up the whole run (scheduled functions stop at 30 s).
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(8000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = new Error(body?.error?.message || `HTTP ${res.status}`);
    e.body = body;
    throw e;
  }
  return body;
}

// Runs fn over items with at most n at once.
export async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  const run = async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]).catch((e) => ({ error: e.message }));
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, run));
  return out;
}

export const store = () => getStore("comment-watch");

// Page tokens made from a long-lived user token never expire, so they are
// kept in the blob store: the watch keeps working after the user token
// (60 days) runs out. A System User token works the same way.
export async function pageToken(s, pageId) {
  // When a new user token is pasted (e.g. with more permissions), start over.
  const mark = createHash("sha256").update(USER_TOKEN() || "").digest("hex").slice(0, 12);
  let cache = (await s.get("page-tokens", { type: "json" })) || {};
  if (USER_TOKEN() && cache._from !== mark) cache = { _from: mark };
  if (cache[pageId]) {
    try {
      await graph(pageId, { fields: "id", access_token: cache[pageId] });
      return cache[pageId];
    } catch {}
  }
  const { access_token } = await graph(pageId, { fields: "access_token", access_token: USER_TOKEN() });
  if (!access_token) throw new Error("no page token (does the token's account manage this page?)");
  cache[pageId] = access_token;
  await s.setJSON("page-tokens", cache);
  return access_token;
}

// Every page the comment watch covers (name by id): the grapes pages, the fixed
// report pages and the token's pages whose name matches REPORT_NAME.
export async function watchedPages() {
  const out = { ...PAGES, ...REPORT_PAGES };
  if (USER_TOKEN()) {
    const all = await managedPages().catch(() => ({}));
    for (const [id, n] of Object.entries(all)) if (REPORT_NAME.test(n)) out[id] = n;
  }
  for (const id of EXCLUDE) delete out[id];
  return out;
}

// Pages the token's account manages (name by id), for trying the watch on other pages.
export async function managedPages() {
  const r = await graph("me/accounts", { fields: "id,name", limit: "200", access_token: USER_TOKEN() });
  return Object.fromEntries((r.data || []).map((p) => [p.id, p.name]));
}

export async function runWatch({ dryRun = false, deadlineMs = 24000, pageIds = null, names = {}, sinceHours = 0 } = {}) {
  const started = Date.now();
  const s = store();
  const state = (await s.get("state", { type: "json" })) || {};
  const now = new Date();
  // Look back a bit more than the gap since the last run, so nothing slips.
  const since = sinceHours ? new Date(Date.now() - sinceHours * 3600e3) : state.lastRun ? new Date(new Date(state.lastRun).getTime() - 15 * 60e3) : new Date(Date.now() - 48 * 3600e3);
  const sinceUnix = Math.floor(since.getTime() / 1000);
  const reportPages = { ...REPORT_PAGES };
  if (!pageIds && USER_TOKEN()) {
    const all = await managedPages().catch(() => ({}));
    for (const [id, n] of Object.entries(all)) if (REPORT_NAME.test(n) && !PAGES[id]) reportPages[id] = n;
  }
  const ids = (pageIds || (env("WATCH_PAGE_IDS", "") ? env("WATCH_PAGE_IDS", "").split(",") : [...Object.keys(PAGES), ...Object.keys(reportPages)])).filter((id) => !EXCLUDE.has(id));
  // Each page keeps its own start point, so one slow or failing page never makes
  // every other page look back further and further (it only re-checks itself).
  const pageRuns = { ...(state.pageRuns || {}) };
  const failed = new Set();
  const pageSince = (id) => {
    if (sinceHours) return since;
    const t = pageRuns[id] || state.lastRun;
    const back = t ? new Date(t).getTime() - 15 * 60e3 : Date.now() - 48 * 3600e3;
    return new Date(Math.max(back, Date.now() - 72 * 3600e3));
  };
  const report = { ran_at: now.toISOString(), since: since.toISOString(), dry_run: dryRun, pages: {}, hidden: [], unsure: [], errors: [] };
  if (!USER_TOKEN() && !(await s.get("page-tokens"))) {
    report.errors.push("META_PAGES_TOKEN not set");
    return report;
  }

  // Pages run 6 at a time. A page not reached in time is simply checked next run.
  await pool(ids, 6, async (pageId) => {
    if (Date.now() - started > deadlineMs) {
      report.errors.push(`time up before page ${pageId}`);
      failed.add(pageId);
      return;
    }
    const since = pageSince(pageId);
    const sinceUnix = Math.floor(since.getTime() / 1000);
    const name = PAGES[pageId] || reportPages[pageId] || names[pageId] || pageId;
    const reportOnly = Boolean(reportPages[pageId]) || Boolean(pageIds && !PAGES[pageId]);
    const stat = (report.pages[name] = { checked: 0, hidden: 0, unsure: 0 });
    const pageStart = Date.now();
    try {
      const pt = await pageToken(s, pageId);
      // Organic posts and ad (dark) posts. updated_time moves when someone comments.
      const listErr = (what) => (e) => {
        report.errors.push(`${name} ${what}: ${e.message}`);
        return { data: [] };
      };
      const [pub, ads] = await Promise.all([
        graph(`${pageId}/published_posts`, { fields: "id,updated_time", limit: "25", access_token: pt }).catch(listErr("posts")),
        graph(`${pageId}/ads_posts`, { fields: "id,updated_time", limit: "50", include_inline_create: "true", access_token: pt }).catch(listErr("ad posts")),
      ]);
      // Organic posts: skip ones untouched since the last run. Ad posts: always check
      // (their updated_time does not move when people comment).
      const organic = (pub.data || []).filter((p) => !p.updated_time || new Date(p.updated_time) >= since);
      const posts = [...new Map([...organic, ...(ads.data || [])].map((p) => [p.id, p])).values()];
      stat.posts = posts.length;
      stat.ad_posts = (ads.data || []).length;
      const comments = (
        await pool(posts, 8, (p) =>
          (Date.now() - started > deadlineMs + 2000 ? Promise.reject(new Error("time up")) : graph(`${p.id}/comments`, {
            filter: "stream",
            order: "reverse_chronological",
            since: String(sinceUnix),
            limit: "100",
            fields: "id,message,from{id,name},created_time,is_hidden,can_hide,permalink_url",
            access_token: pt,
          }))
            .then((r) => (r.data || []).map((c) => ({ ...c, post: p.id })))
            .catch((e) => {
              stat.comment_errors = (stat.comment_errors || 0) + 1;
              if (stat.comment_errors === 1) report.errors.push(`${name} comments: ${e.message}`);
              return [];
            }),
        )
      ).flatMap((r) => (Array.isArray(r) ? r : []));
      stat.ms = Date.now() - pageStart;

      const seenIds = new Set();
      for (const c of comments) {
        // The same comment can come back through both an organic post and its ad post.
        if (seenIds.has(c.id)) continue;
        seenIds.add(c.id);
        if (c.is_hidden || c.from?.id === pageId) continue;
        if (new Date(c.created_time) < since) continue;
        stat.checked++;
        const text = String(c.message || "");
        const verdict = reportOnly ? classifyKalan(text) : classify(text);
        const row = { page: name, page_id: pageId, name: c.from?.name || "", text: text.slice(0, 300), at: c.created_time, link: c.permalink_url || "", id: c.id };
        if (LIST_ONLY_NAME.test(name) && verdict !== "ok") {
          stat.unsure++;
          report.unsure.push({ ...row, would_hide: verdict === "hide" });
        } else if (reportOnly && verdict === "unsure") {
          // Kalan / GrillSmith: clear bad comments are hidden (owner, Dec 20); unsure ones are listed.
          stat.unsure++;
          report.unsure.push({ ...row, would_hide: false });
        } else if (verdict === "hide" && c.can_hide !== false) {
          if (!dryRun) await graph(c.id, { is_hidden: "true", access_token: pt }, "POST");
          stat.hidden++;
          report.hidden.push(row);
        } else if (verdict === "unsure") {
          stat.unsure++;
          report.unsure.push(row);
        }
      }
    } catch (e) {
      report.errors.push(`${name}: ${e.message}`);
    }
    if (report.errors.some((e) => e.startsWith(`${name} `) || e.startsWith(`${name}:`))) failed.add(pageId);
  });
  for (const id of ids) if (!failed.has(id)) pageRuns[id] = now.toISOString();

  if (!dryRun) await postReplies(s, report);

  if (!dryRun) {
    const keep = (arr, add, n) => [...add, ...(arr || [])].slice(0, n);
    await s.setJSON("state", {
      // Keep the old start point when the run did not finish or a page failed (e.g. expired
      // token), so the next good run goes back and checks what was missed.
      lastRun: report.errors.length ? state.lastRun || since.toISOString() : now.toISOString(),
      pageRuns,
      hidden: keep(state.hidden, report.hidden, 300),
      unsure: keep(state.unsure, report.unsure, 200),
      runs: keep(state.runs, [{ at: report.ran_at, pages: report.pages, errors: report.errors }], 50),
    });
  }
  return report;
}

// Hides ONE comment the watch flagged on a report-only page, after the owner said yes.
// Only ids already listed in state.unsure can be hidden this way.
export async function hideFlagged(commentId) {
  const s = store();
  const state = (await s.get("state", { type: "json" })) || {};
  const row = (state.unsure || []).find((r) => r.id === commentId);
  if (!row) return { ok: false, error: "not in the flagged list" };
  let pageId = row.page_id;
  if (!pageId) {
    const byName = { ...REPORT_PAGES, ...(await managedPages().catch(() => ({}))) };
    pageId = Object.keys(byName).find((id) => byName[id] === row.page);
  }
  if (!pageId) return { ok: false, error: "page not found" };
  const pt = await pageToken(s, pageId);
  await graph(commentId, { is_hidden: "true", access_token: pt }, "POST");
  const done = { ...row, hidden_on_ok: new Date().toISOString() };
  await s.setJSON("state", {
    ...state,
    unsure: (state.unsure || []).filter((r) => r.id !== commentId),
    hidden: [done, ...(state.hidden || [])].slice(0, 300),
  });
  return { ok: true, hidden: done };
}

// Posts the owner-approved replies in ./replies.mjs that were not posted yet.
async function postReplies(s, report) {
  const done = (await s.get("replied", { type: "json" })) || {};
  report.replied = [];
  for (const r of REPLIES) {
    if (done[r.comment]) continue;
    try {
      const pt = await pageToken(s, r.page);
      const res = await graph(`${r.comment}/comments`, { message: r.text, access_token: pt }, "POST");
      done[r.comment] = { at: new Date().toISOString(), id: res.id };
      report.replied.push({ comment: r.comment, id: res.id });
    } catch (e) {
      (report.reply_errors ||= []).push(`${r.comment}: ${e.message}`);
    }
  }
  await s.setJSON("replied", done);
}
