// Inbox watch (owner asked Dec 25 2026): READ-ONLY. Lists Messenger conversations on the
// watched pages where the customer wrote last and nobody has answered for 2+ hours, and
// marks the ones that sound like a complaint. It never sends a message.
// Needs the pages_messaging permission on the user token in META_PAGES_TOKEN.
import { graph, pool, pageToken, store, watchedPages } from "./comments.mjs";

const WAIT_MS = 2 * 3600e3; // unanswered this long = needs attention
const LOOKBACK_MS = 3 * 24 * 3600e3; // only conversations active in the last 3 days
const COMPLAINT = new RegExp(
  [
    "scam", "budol", "peke", "fake", "manloloko", "niloko", "refund", "ibalik", "palitan", "replace",
    "patay", "tuyo", "tuyot", "walang ugat", "hindi buhay", "di buhay", "sira", "basag", "bent", "baluktot",
    "kulang", "iba ang dumating", "iba dumating", "wala pa", "hindi pa dumating", "di pa dumating", "nasaan",
    "reklamo", "complain", "krudo", "dismayado", "disappointed",
  ].join("|"),
  "i",
);

export async function runInbox({ deadlineMs = 22000 } = {}) {
  const started = Date.now();
  const s = store();
  const pages = await watchedPages();
  const now = Date.now();
  const report = { ran_at: new Date(now).toISOString(), pages: {}, waiting: [], errors: [] };
  await pool(Object.entries(pages), 5, async ([pageId, name]) => {
    if (Date.now() - started > deadlineMs) return report.errors.push(`${name}: time up`);
    try {
      const pt = await pageToken(s, pageId);
      const r = await graph(`${pageId}/conversations`, {
        fields: "updated_time,link,participants,messages.limit(1){message,from,created_time}",
        limit: "25",
        access_token: pt,
      });
      let n = 0;
      for (const c of r.data || []) {
        const last = c.messages?.data?.[0];
        if (!last) continue;
        const at = new Date(last.created_time).getTime();
        if (now - at > LOOKBACK_MS) continue;
        n++;
        if (last.from?.id === pageId) continue; // the page answered last
        const text = last.message || "(attachment)";
        const complaint = COMPLAINT.test(text);
        if (now - at < WAIT_MS && !complaint) continue;
        report.waiting.push({
          page: name, page_id: pageId, from: last.from?.name || "", text: text.slice(0, 300),
          at: last.created_time, complaint, link: c.link ? `https://www.facebook.com${c.link}` : "",
        });
      }
      report.pages[name] = n;
    } catch (e) {
      report.errors.push(`${name}: ${e.message}`);
    }
  });
  report.waiting.sort((a, b) => (b.complaint - a.complaint) || b.at.localeCompare(a.at));
  await s.setJSON("inbox", report);
  return report;
}
