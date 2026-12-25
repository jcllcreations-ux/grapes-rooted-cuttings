// GET /api/comment-report: what the comment watch hid and what it was unsure
// about (public comments only; no tokens or private data).
// ?run=1 runs a check now; add &dry=1 to only list, without hiding.
// ?hide=<commentId> hides one already-flagged comment (report-only pages, owner's OK).
// ?try=other[&match=grill] lists what it WOULD hide on the token's other pages (never hides).
import { PAGES, hideFlagged, managedPages, runWatch, store } from "../lib/comments.mjs";
import { json } from "../lib/order.mjs";

export default async (req) => {
  const u = new URL(req.url);
  const headers = { "Cache-Control": "no-store" };
  // ?try=other&dry=1 : dry run on the token's OTHER pages (not the grapes ones), nothing hidden.
  if (u.searchParams.get("try") === "other") {
    const all = await managedPages().catch(() => ({}));
    const filter = (u.searchParams.get("match") || "").toLowerCase();
    const names = Object.fromEntries(
      Object.entries(all).filter(([id, n]) => !PAGES[id] && (!filter || n.toLowerCase().includes(filter))),
    );
    const report = await runWatch({ dryRun: true, pageIds: Object.keys(names), names, sinceHours: 48 });
    return json(200, report, headers);
  }
  // ?hide=<commentId>: hide one comment from the flagged list (owner approved it).
  if (u.searchParams.get("hide")) {
    const r = await hideFlagged(u.searchParams.get("hide")).catch((e) => ({ ok: false, error: e.message }));
    return json(r.ok ? 200 : 400, r, headers);
  }
  // ?inbox=1 runs the read-only inbox check now (sends nothing).
  if (u.searchParams.get("inbox") === "1") {
    const { runInbox } = await import("../lib/inbox.mjs");
    return json(200, privateInbox(await runInbox(), u.searchParams.get("key")), headers);
  }
  if (u.searchParams.get("run") === "1") {
    // &hours=N looks back N hours (max 72) instead of since the last run, to catch up after a gap.
    const hours = Math.min(72, Math.max(0, Number(u.searchParams.get("hours")) || 0));
    const report = await runWatch({ dryRun: u.searchParams.get("dry") === "1", sinceHours: hours });
    return json(200, report, headers);
  }
  const state = (await store().get("state", { type: "json" })) || {};
  return json(200, {
    last_run: state.lastRun || null,
    token_set: Boolean(process.env.META_PAGES_TOKEN),
    runs: (state.runs || []).slice(0, 12),
    unsure: state.unsure || [],
    hidden: state.hidden || [],
    replied: (await store().get("replied", { type: "json" })) || {},
    // Read-only inbox check (hourly): conversations waiting 2+ h for an answer, complaints first.
    // Customer message text and names are private: shown only with ?key=<INBOX_KEY env>.
    // Without the key the report shows page, time, complaint flag and the inbox link only.
    inbox: privateInbox((await store().get("inbox", { type: "json" })) || null, u.searchParams.get("key")),
  }, headers);
};

function privateInbox(inbox, key) {
  if (!inbox) return null;
  const secret = process.env.INBOX_KEY || "";
  if (secret && key === secret) return inbox;
  return { ...inbox, waiting: (inbox.waiting || []).map(({ text, from, ...rest }) => rest) };
}

export const config = { path: "/api/comment-report" };
