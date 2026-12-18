// Scheduled every 20 minutes: hides bad comments on the grapes pages (posts
// and ads) even when nobody's computer is on. Logic in ../lib/comments.mjs.
import { runWatch } from "../lib/comments.mjs";

export default async () => {
  const report = await runWatch();
  console.log("comment-watch", JSON.stringify({ pages: report.pages, hidden: report.hidden.length, unsure: report.unsure.length, errors: report.errors }));
};

export const config = { schedule: "*/20 * * * *" };
