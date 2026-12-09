// The daily Discord post, run by .github/workflows/discord-daily.yml at 23:41 UTC (backups at 01:23 and 03:07)
// (after the last game's reel goes out at 23:00 UTC):
// - #bible-question: answers yesterday's question (with everyone who reacted with
//   the right letter and only that one) and posts today's, a multiple choice
//   answered with 🇦 🇧 🇨 reactions. Today's question comes from one of the day's
//   reels (one game a day, in turn): "in which book of the Bible is this story?",
//   from the reel's Bible reference. Without a usable reel it comes from
//   questions.json. Questions are numbered; the right letter of question N is
//   letterOf(N), so nothing has to be stored anywhere.
// - On Sundays: the week's leaderboard in #bible-question, and the Bible Scholar
//   role moves to the week's best answerers.
// - #announcements: the reel each game's channel published in the last day and
//   that is not announced yet (Upload-Post history of every game's profile in
//   GAMES, UPLOAD_POST_BGP_API_KEY), as each game's `announce` says: "daily", or
//   "sometimes" (only reels uploaded on a Wednesday or Saturday, UTC).
// Running it twice the same day does nothing new.
//
//   bun tools/discord/daily.ts [--dry] [--dry --force]   (--force: show a new question even if today's is out)
//   bun tools/discord/daily.ts --catch-up   (run every hour by discord-replies.yml: does the night's post
//   if GitHub skipped or delayed the nightly run). Any real run only works between 23:30 and 12:00 UTC.
import fs from "node:fs";
import path from "node:path";
import { api, GAMES, GUILD, steamLink } from "./discord";

const DRY = process.argv.includes("--dry");
const FORCE = DRY && process.argv.includes("--force");
// Never between 12:00 and 23:30 UTC, whoever starts it: the day's reels aren't all out
// yet, and a new question there would take tonight's place (GitHub started a nightly
// run at 13:06 UTC on 2026-12-07 and posted question #9 half a day early).
if (!DRY) {
  const now = new Date();
  const min = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (min < 23 * 60 + 30 && min >= 12 * 60) { console.log("not between 23:30 and 12:00 UTC: nothing to do"); process.exit(0); }
}
const QTITLE = "# 📖 Question"; // also matches the first, hand-posted "# 📖 Question of the day"
const WTITLE = "# 🏆 Weekly leaderboard";
const SCHOLAR = "Bible Scholar";
const LETTERS = ["🇦", "🇧", "🇨"];
type Q = { q: string; mq?: string; options: string[]; a: string; ref: string };
const questions: Q[] = JSON.parse(fs.readFileSync(path.join(import.meta.dir, "questions.json"), "utf8"));

// The "question day" runs from 12:00 to 12:00 UTC, so a late run after midnight
// still counts as the same evening.
const dayOf = (t: number) => Math.floor((t - 12 * 3600e3) / 86400e3);
const today = dayOf(Date.now());

// A fixed, unguessable-looking letter per question number.
function mix(n: number) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const letterOf = (n: number) => mix(n) % LETTERS.length;

type Reaction = { emoji: { name: string }; count: number; me: boolean };
type Msg = { id: string; content: string; timestamp: string; author: { id: string }; thread?: { id: string }; reactions?: Reaction[] };
const me: { id: string } = await api("GET", "/users/@me");
const channels: { id: string; name: string }[] = await api("GET", `/guilds/${GUILD}/channels`);
const channel = (name: string) => {
  const c = channels.find((x) => x.name === name);
  if (!c) throw new Error(`no #${name}: run tools/discord/setup.ts`);
  return c.id;
};
const mine = async (ch: string): Promise<Msg[]> => ((await api("GET", `/channels/${ch}/messages?limit=50`)) as Msg[]).filter((m) => m.author.id === me.id);

async function send(ch: string, content: string, ping: string[] = []): Promise<Msg | null> {
  if (DRY) { console.log(`--- #${channels.find((c) => c.id === ch)?.name ?? ch}\n${content}`); return null; }
  return api("POST", `/channels/${ch}/messages`, { content, allowed_mentions: { parse: [], users: ping.slice(0, 100) } });
}

// Everyone (not a bot) who reacted with `emoji` on a message.
async function reactors(ch: string, msg: string, emoji: string): Promise<string[]> {
  const ids: string[] = [];
  for (let after = "0"; ;) {
    const page: { id: string; bot?: boolean }[] = await api("GET", `/channels/${ch}/messages/${msg}/reactions/${encodeURIComponent(emoji)}?limit=100&after=${after}`);
    ids.push(...page.filter((u) => !u.bot).map((u) => u.id));
    if (page.length < 100) return ids;
    after = page[page.length - 1].id;
  }
}

// Mentions, split so no message goes over Discord's 2000 characters.
function mentionLines(label: string, ids: string[]): string[] {
  const lines: string[] = [];
  let line = label;
  for (const id of ids) {
    const m = `<@${id}>`;
    if (line.length + m.length > 1800) { lines.push(line.replace(/, $/, "")); line = "🎉 Also correct: "; }
    line += `${m}, `;
  }
  lines.push(line.replace(/, $/, ""));
  return lines;
}

// ---- Upload-Post: each game's reels.
type H = { platform: string; success: boolean; post_url?: string; upload_timestamp: string; post_title?: string; post_caption?: string };
const key = process.env.UPLOAD_POST_BGP_API_KEY;
if (!key) console.log("no UPLOAD_POST_BGP_API_KEY: no reel questions or announcements");
const history = new Map<string, H[]>();
for (const g of key ? GAMES.filter((x) => x.profile) : []) {
  const r = await fetch(`https://api.upload-post.com/api/uploadposts/history?profile_username=${g.profile}&limit=50`, { headers: { Authorization: `Apikey ${key}` } });
  history.set(g.profile!, (((await r.json().catch(() => ({}))) as { history?: H[] }).history ?? []).filter((h) => h.success && h.post_url));
}
const todaysReels = (profile: string) =>
  (history.get(profile) ?? []).filter((h) => h.platform === "youtube" && Date.parse(h.upload_timestamp) > Date.now() - 26 * 3600e3);
// "Did you know …? 🌅 | Bible Story #Shorts" → "Did you know …? 🌅"
const cleanTitle = (t = "") => t.split("\n")[0].replace(/\s*(\|\s*)?(#\w+\s*)+$/u, "").split(" | ")[0].trim();

// ---- Bible books, to turn a reel's reference into a question.
const OT = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings",
  "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah",
  "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi"];
const NT = ["Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians",
  "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John",
  "3 John", "Jude", "Revelation"];
// Wrong options come from the well-known books of the same testament.
const OT_PICK = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "1 Kings", "2 Kings", "Esther", "Job",
  "Psalms", "Proverbs", "Isaiah", "Jeremiah", "Daniel", "Jonah"];
const NT_PICK = ["Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "Galatians", "Hebrews", "Revelation"];
const bookRe = new RegExp(`(?<![\\w])(${[...OT, ...NT].sort((a, b) => b.length - a.length).map((b) => b.replace(/ /g, "\\s")).join("|")})\\s+\\d`, "g");
const booksIn = (s: string) => [...s.matchAll(bookRe)].map((m) => m[1].replace(/\s/g, " "));

// The book a reel's story is from: the reference in its title, else the first one
// in its 📖 / "Source:" line. Every book named anywhere is kept off the wrong options.
function reelBook(v: H): { book: string; named: string[] } | null {
  const title = cleanTitle(v.post_title);
  const refLine = (v.post_caption ?? "").split("\n").find((l) => /^\s*(📖|Source:)/u.test(l)) ?? "";
  const named = [...booksIn(title), ...booksIn(refLine)];
  return named.length ? { book: named[0], named } : null;
}

// Three options with the right one at letterOf(n).
function arrange(n: number, right: string, wrong: string[]): string[] {
  const opts = [...wrong.slice(0, LETTERS.length - 1)];
  opts.splice(letterOf(n), 0, right);
  return opts;
}

function reelQuestion(n: number) {
  const games = GAMES.filter((g) => g.profile);
  for (let k = 0; k < games.length; k++) {
    const g = games[(n + k) % games.length];
    for (const v of todaysReels(g.profile!)) {
      const b = reelBook(v);
      if (!b) continue;
      const pool = (OT.includes(b.book) ? OT_PICK : NT_PICK).filter((x) => !b.named.includes(x));
      const wrong = [pool[mix(n + 1) % pool.length]];
      const rest = pool.filter((x) => x !== wrong[0]);
      wrong.push(rest[mix(n + 2) % rest.length]);
      const title = cleanTitle(v.post_title);
      return {
        options: arrange(n, b.book, wrong),
        text: `🎬 From today's **${g.name}** video: *${title}*\n**In which book of the Bible is this story?**`,
        hint: `Not sure? Watch the video: <${v.post_url}>`,
      };
    }
  }
  return null;
}

function listQuestion(n: number) {
  const q = questions[n % questions.length];
  return { options: arrange(n, q.options[0], q.options.slice(1)), text: `**${q.mq ?? q.q}**`, hint: "" };
}

// ---- 1. The Bible question.
const qch = channel("bible-question");
{
  const posted = (await mine(qch)).filter((m) => m.content.startsWith(QTITLE));
  const last = posted[0];
  if (last && !FORCE && dayOf(Date.parse(last.timestamp)) === today) console.log("question already posted today");
  else {
    const lastN = last ? Number(last.content.match(/^# 📖 Question #(\d+)/)?.[1] ?? 0) : 0;
    if (last) await answer(last, lastN);
    const n = lastN + 1;
    const q = reelQuestion(n) ?? listQuestion(n);
    const m = await send(qch, `${QTITLE} #${n}
${q.text}

${q.options.map((o, i) => `${LETTERS[i]} ${o}`).join("\n")}

React with ${LETTERS.join(", ")} to answer.${q.hint ? ` ${q.hint}` : ""}
Tomorrow: the answer and everyone who got it right. Chat about it in the thread 👇`);
    if (m) {
      for (const l of LETTERS) await api("PUT", `/channels/${qch}/messages/${m.id}/reactions/${encodeURIComponent(l)}/@me`);
      await api("POST", `/channels/${qch}/messages/${m.id}/threads`, { name: `Question #${n}`, auto_archive_duration: 1440 });
    }
    console.log("question", n, q.text.split("\n")[0]);
  }
}

async function answer(last: Msg, n: number) {
  // The first question (hand-posted) had no number or options: answer it in its thread.
  if (!n) {
    const prev = questions.find((x) => last.content.includes(x.q));
    if (!prev) return;
    const text = `✅ **Answer:** ${prev.a}\n📖 ${prev.ref}`;
    try { await send(last.id, text); } catch { await send(qch, `${text}\n(Question: ${prev.q})`); }
    return;
  }
  const options = last.content.split("\n").map((l) => LETTERS.findIndex((x) => l.startsWith(`${x} `)) >= 0 ? l.slice(l.indexOf(" ") + 1) : null).filter((x) => x != null);
  const right = letterOf(n);
  const votes = await Promise.all(LETTERS.map((l) => reactors(qch, last.id, l)));
  const counts = new Map<string, number>();
  for (const v of votes) for (const id of v) counts.set(id, (counts.get(id) ?? 0) + 1);
  // Right letter only: whoever clicked several letters doesn't count.
  const correct = votes[right].filter((id) => counts.get(id) === 1);

  const lines = [`✅ **Answer to question #${n}:** ${LETTERS[right]} **${options[right]}**`];
  const video = last.content.match(/Watch the video: <([^>]+)>/)?.[1];
  const listed = questions.find((x) => last.content.includes(`**${x.mq ?? x.q}**`));
  if (video) {
    const reel = [...history.values()].flat().find((h) => h.post_url === video);
    const ref = (reel?.post_caption ?? "").split("\n").find((l) => /^\s*(📖|Source:)/u.test(l))?.replace(/^\s*(📖|Source:)\s*/u, "");
    lines.push(`${ref ? `📖 ${ref}\n` : ""}▶️ The video: ${video}`);
  }
  else if (listed) lines.push(`${listed.a}\n📖 ${listed.ref}`);
  if (correct.length) lines.push(...mentionLines("🎉 Correct: ", correct));
  else if (counts.size) lines.push("Nobody got this one. Try today's! 👇");
  // First message: the answer and as many names as fit; the rest go on their own.
  let first = lines.shift()!;
  while (lines.length && first.length + lines[0].length < 1900) first += `\n${lines.shift()}`;
  await send(qch, first, correct);
  for (const l of lines) await send(qch, l, correct);
  console.log("answered", n, `${correct.length} correct of ${counts.size}`);
}

// ---- 2. Sundays: the week's leaderboard and the Bible Scholar role.
if (new Date(Date.now() - 12 * 3600e3).getUTCDay() === 0) {
  const msgs = await mine(qch);
  const lastBoard = msgs.find((m) => m.content.startsWith(WTITLE));
  if (lastBoard && dayOf(Date.parse(lastBoard.timestamp)) === today) console.log("leaderboard already posted today");
  else {
    const since = lastBoard ? Date.parse(lastBoard.timestamp) : Date.now() - 7 * 86400e3;
    const score = new Map<string, number>();
    for (const m of msgs.filter((m) => Date.parse(m.timestamp) > since)) {
      for (const l of m.content.split("\n").filter((l) => l.startsWith("🎉"))) {
        for (const [, id] of l.matchAll(/<@(\d+)>/g)) score.set(id, (score.get(id) ?? 0) + 1);
      }
    }
    const board = [...score].sort((a, b) => b[1] - a[1]);
    const best = board.length ? board.filter(([, s]) => s === board[0][1]).map(([id]) => id) : [];
    const before = [...(lastBoard?.content.split("\n").find((l) => l.startsWith("👑"))?.matchAll(/<@(\d+)>/g) ?? [])].map((x) => x[1]);

    const roles: { id: string; name: string }[] = await api("GET", `/guilds/${GUILD}/roles`);
    let role = roles.find((r) => r.name === SCHOLAR);
    if (!role && !DRY && best.length) role = await api("POST", `/guilds/${GUILD}/roles`, { name: SCHOLAR, color: 0xf1c40f, hoist: true, mentionable: true });
    if (role && !DRY) {
      for (const id of before.filter((id) => !best.includes(id))) await api("DELETE", `/guilds/${GUILD}/members/${id}/roles/${role.id}`).catch(() => {});
      for (const id of best) await api("PUT", `/guilds/${GUILD}/members/${id}/roles/${role.id}`).catch((e) => console.log("role", id, String(e)));
    }
    if (board.length) {
      await send(qch, `${WTITLE}
${board.slice(0, 10).map(([id, s], i) => `${i + 1}. <@${id}>: ${s} right`).join("\n")}

👑 ${best.map((id) => `<@${id}>`).join(", ")} ${best.length > 1 ? "are" : "is"} this week's **${SCHOLAR}**! The role is yours until next Sunday.
Answer every day to climb the board. A new week starts now 💪`, best);
      console.log("leaderboard", board.length, "players");
    } else console.log("no right answers this week: no leaderboard");
  }
}

// ---- 3. Each game's reel of the last day (every brand on Upload-Post posts one a day):
// one message per reel, with the YouTube link (Discord shows the video) and the others.
{
  const ch = channel("announcements");
  const done = (await mine(ch)).map((m) => m.content).join("\n");
  for (const g of GAMES.filter((x) => x.profile && x.announce)) {
    const all = history.get(g.profile!) ?? [];
    for (const v of todaysReels(g.profile!)) {
      if (done.includes(v.post_url!)) continue;
      if (g.announce === "sometimes" && ![3, 6].includes(new Date(Date.parse(v.upload_timestamp)).getUTCDay())) continue;
      // The same reel on the other networks: uploaded within minutes of the YouTube one.
      const t = Date.parse(v.upload_timestamp);
      const other = (pl: string) => all.find((h) => h.platform === pl && Math.abs(Date.parse(h.upload_timestamp) - t) < 20 * 60e3)?.post_url;
      const links = [["TikTok", other("tiktok")], ["Instagram", other("instagram")], ["Facebook", other("facebook")]].filter(([, u]) => u);
      const title = cleanTitle(v.post_title);
      const steam = g.links.find(([n, u]) => n === "Steam" && u)?.[1];
      await send(ch, `# 🎬 ${title}
${g.emoji} New video from **${g.name}**
▶️ ${v.post_url}
${links.length ? `Also on ${links.map(([n, u]) => `[${n}](<${u}>)`).join(" · ")}\n` : ""}${steam ? `🎮 Wishlist **${g.name}** on Steam: <${steamLink(steam, "daily-video")}>` : `🎮 **${g.name}** is coming soon to Steam!`}`);
      console.log("announced", g.name, title);
    }
  }
}
