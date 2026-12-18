// GET /api/comment-report: what the comment watch hid and what it was unsure
// about (public comments only; no tokens or private data).
// ?run=1 runs a check now; add &dry=1 to only list, without hiding.
import { runWatch, store } from "../lib/comments.mjs";
import { json } from "../lib/order.mjs";

export default async (req) => {
  const u = new URL(req.url);
  const headers = { "Cache-Control": "no-store" };
  if (u.searchParams.get("run") === "1") {
    const report = await runWatch({ dryRun: u.searchParams.get("dry") === "1" });
    return json(200, report, headers);
  }
  const state = (await store().get("state", { type: "json" })) || {};
  return json(200, {
    last_run: state.lastRun || null,
    token_set: Boolean(process.env.META_PAGES_TOKEN),
    runs: (state.runs || []).slice(0, 12),
    unsure: state.unsure || [],
    hidden: state.hidden || [],
  }, headers);
};

export const config = { path: "/api/comment-report" };
