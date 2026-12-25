// Scheduled every hour at :10: READ-ONLY inbox check (sends nothing). Logic in ../lib/inbox.mjs.
import { runInbox } from "../lib/inbox.mjs";

export default async () => {
  const r = await runInbox();
  console.log("inbox-watch", JSON.stringify({ pages: r.pages, waiting: r.waiting.length, errors: r.errors }));
};

export const config = { schedule: "10 * * * *" };
