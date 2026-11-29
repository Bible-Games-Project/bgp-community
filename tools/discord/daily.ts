// The daily Discord post, run by .github/workflows/discord-daily.yml at 23:30 UTC
// (after the last game's reel goes out at 23:00 UTC):
// - answers yesterday's Bible question in its thread and posts today's
//   (tools/discord/questions.json, one a day from QUESTIONS_START, then it loops);
// - announces in #announcements the reel each game's channel published in the
//   last day and that is not announced yet (Upload-Post history of every game's
//   profile in GAMES, UPLOAD_POST_BGP_API_KEY).
// Running it twice the same day does nothing new.
//
//   bun tools/discord/daily.ts [--dry]
import fs from "node:fs";
import path from "node:path";
import { api, GAMES, GUILD } from "./discord";

const DRY = process.argv.includes("--dry");
const QUESTIONS_START = Date.UTC(2026, 10, 28); // day 0; the first question was posted by hand on Nov 29
const QTITLE = "# 📖 Question of the day";
const questions: { q: string; a: string; ref: string }[] = JSON.parse(fs.readFileSync(path.join(import.meta.dir, "questions.json"), "utf8"));

type Msg = { id: string; content: string; author: { id: string }; thread?: { id: string } };
const me: { id: string } = await api("GET", "/users/@me");
const channels: { id: string; name: string }[] = await api("GET", `/guilds/${GUILD}/channels`);
const channel = (name: string) => {
  const c = channels.find((x) => x.name === name);
  if (!c) throw new Error(`no #${name}: run tools/discord/setup.ts`);
  return c.id;
};
const mine = async (ch: string): Promise<Msg[]> => ((await api("GET", `/channels/${ch}/messages?limit=50`)) as Msg[]).filter((m) => m.author.id === me.id);

async function send(ch: string, content: string, file?: string): Promise<Msg | null> {
  if (DRY) { console.log(`--- #${channels.find((c) => c.id === ch)?.name ?? ch}${file ? ` + ${path.basename(file)}` : ""}\n${content}`); return null; }
  if (!file) return api("POST", `/channels/${ch}/messages`, { content, allowed_mentions: { parse: [] } });
  const f = new FormData();
  f.append("payload_json", JSON.stringify({ content, allowed_mentions: { parse: [] }, attachments: [{ id: 0, filename: path.basename(file) }] }));
  f.append("files[0]", new Blob([fs.readFileSync(file)], { type: "image/jpeg" }), path.basename(file));
  return api("POST", `/channels/${ch}/messages`, f);
}

// 1. The Bible question.
{
  const ch = channel("bible-question");
  const day = Math.floor((Date.now() - QUESTIONS_START) / 86400e3);
  const today = questions[((day % questions.length) + questions.length) % questions.length];
  const posted = (await mine(ch)).filter((m) => m.content.startsWith(QTITLE));
  const last = posted[0];
  if (last?.content.includes(today.q)) console.log("question already posted today");
  else {
    if (last) {
      const prev = questions.find((x) => last.content.includes(x.q));
      if (prev) {
        const answer = `✅ **Answer:** ${prev.a}\n📖 ${prev.ref}`;
        // The thread started from a message has the message's id.
        try { await send(last.id, answer); } catch { await send(ch, `${answer}\n(Question: ${prev.q})`); }
      }
    }
    const m = await send(ch, `${QTITLE}\n${today.q}\n\nAnswer in the thread below 👇 (the answer comes tomorrow)`);
    if (m) await api("POST", `/channels/${ch}/messages/${m.id}/threads`, { name: `Answers: ${today.q}`.slice(0, 95), auto_archive_duration: 1440 });
    console.log("question", today.q);
  }
}

// 2. Each game's reel of the last day (every brand on Upload-Post posts one a day):
// one message per reel, with the YouTube link (Discord shows the video) and the others.
{
  const ch = channel("announcements");
  const done = (await mine(ch)).map((m) => m.content).join("\n");
  type H = { platform: string; success: boolean; post_url?: string; upload_timestamp: string; post_title?: string };
  const key = process.env.UPLOAD_POST_BGP_API_KEY;
  if (!key) console.log("no UPLOAD_POST_BGP_API_KEY: no reel announcements");
  for (const g of key ? GAMES.filter((x) => x.profile) : []) {
    const r = await fetch(`https://api.upload-post.com/api/uploadposts/history?profile_username=${g.profile}&limit=20`, { headers: { Authorization: `Apikey ${key}` } });
    const history = (((await r.json().catch(() => ({}))) as { history?: H[] }).history ?? []).filter((h) => h.success && h.post_url);
    const yt = history.filter((h) => h.platform === "youtube" && Date.parse(h.upload_timestamp) > Date.now() - 26 * 3600e3);
    for (const v of yt) {
      if (done.includes(v.post_url!)) continue;
      // The same reel on the other networks: uploaded within minutes of the YouTube one.
      const t = Date.parse(v.upload_timestamp);
      const other = (pl: string) => history.find((h) => h.platform === pl && Math.abs(Date.parse(h.upload_timestamp) - t) < 20 * 60e3)?.post_url;
      const links = [["TikTok", other("tiktok")], ["Instagram", other("instagram")], ["Facebook", other("facebook")]].filter(([, u]) => u);
      const title = (v.post_title ?? "").split("\n")[0].replace(/\s*(\|\s*)?(#\w+\s*)+$/u, "").replace(/\s*\|\s*$/, "").trim();
      const steam = g.links.find(([n, u]) => n === "Steam" && u)?.[1];
      await send(ch, `# 🎬 ${title}
${g.emoji} New video from **${g.name}**
▶️ ${v.post_url}
${links.length ? `Also on ${links.map(([n, u]) => `[${n}](<${u}>)`).join(" · ")}\n` : ""}${steam ? `🎮 Wishlist **${g.name}** on Steam: <${steam}>` : `🎮 **${g.name}** is coming soon to Steam!`}`);
      console.log("announced", g.name, title);
    }
  }
}
