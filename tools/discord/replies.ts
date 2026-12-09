// Small automatic replies, so nobody who writes is left without an answer. No AI:
// fixed texts, varied, run every hour by .github/workflows/discord-replies.yml.
// - #general, someone joins: 👋 and a welcome that points to the first channels.
// - #introduce-yourself: 👋 and a welcome (the channel is hidden for now, see setup.ts).
// - #feedback, a new post: a thank-you in the post.
// - #prayer-requests: only a 🙏 reaction (a bot doesn't promise to pray).
// - Anyone who mentions the bot anywhere: where to find the games and the question.
// - Someone gets a donor role (the website gives them): a thank-you in #general that
//   doesn't name them (not everyone wants their donation public), found in the audit log.
// The bot's own reaction marks a message as done, so nothing gets two replies. It
// only looks at the last two days and never needs to read what people write
// (the bot has no Message Content intent, and doesn't need it).
//
//   bun tools/discord/replies.ts [--dry]
import { api, GUILD, idTime, DONATE, DONOR_ROLES } from "./discord";

const DRY = process.argv.includes("--dry");
const RECENT = Date.now() - 48 * 3600e3;

type Msg = { id: string; type: number; timestamp: string; author: { id: string; bot?: boolean }; mentions?: { id: string }[]; reactions?: { me: boolean }[] };
type Ch = { id: string; name: string; type: number; parent_id?: string; owner_id?: string };
const me: { id: string } = await api("GET", "/users/@me");
const channels: Ch[] = await api("GET", `/guilds/${GUILD}/channels`);
const ch = (name: string) => channels.find((c) => c.name === name);
const link = (name: string) => (ch(name) ? `<#${ch(name)!.id}>` : `#${name}`);
const threads: Ch[] = ((await api("GET", `/guilds/${GUILD}/threads/active`)) as { threads: Ch[] }).threads;

const pick = (texts: string[], id: string) => texts[Number(BigInt(id) % BigInt(texts.length))];
const done = (m: Msg) => m.reactions?.some((r) => r.me);
const fresh = (m: Msg) => Date.parse(m.timestamp) > RECENT && !m.author.bot && !done(m);
const recent = async (id: string): Promise<Msg[]> => ((await api("GET", `/channels/${id}/messages?limit=50`)) as Msg[]).filter(fresh);

async function react(channel: string, m: Msg, emoji: string) {
  if (DRY) { console.log(`react ${emoji} in ${channel}`); return; }
  await api("PUT", `/channels/${channel}/messages/${m.id}/reactions/${encodeURIComponent(emoji)}/@me`);
}
async function reply(channel: string, m: Msg | null, text: string, user: string) {
  if (DRY) { console.log(`--- reply in ${channel}\n${text}`); return; }
  await api("POST", `/channels/${channel}/messages`, {
    content: text,
    allowed_mentions: { users: [user], replied_user: true },
    ...(m ? { message_reference: { message_id: m.id, fail_if_not_exists: false } } : {}),
  });
}

// Someone joined (Discord's join message in #general).
const general = ch("general");
if (general) {
  for (const m of (await recent(general.id)).filter((m) => m.type === 7)) {
    const u = `<@${m.author.id}>`;
    await react(general.id, m, "👋");
    await reply(general.id, m, pick([
      `Welcome to Bible Games Project, ${u}! 👋 Start in ${link("welcome")}, then tell us a bit about you right here.`,
      `Hi ${u}, so glad you're here! 🙌 Today's Bible question is waiting in ${link("bible-question")}: just react to answer.`,
      `Welcome, ${u}! 🎉 Our games are in ${link("our-games")}, and you can tell us a bit about you right here.`,
    ], m.id), m.author.id);
    console.log("welcomed", m.author.id);
  }
}

// Introductions.
const intro = ch("introduce-yourself");
if (intro) {
  for (const m of await recent(intro.id)) {
    const u = `<@${m.author.id}>`;
    await react(intro.id, m, "👋");
    await reply(intro.id, m, pick([
      `Great to meet you, ${u}! 👋 Thanks for introducing yourself. Don't miss today's question in ${link("bible-question")}.`,
      `Welcome to the family, ${u}! 🙌 If you play any of our games, tell us what you think in ${link("feedback")}.`,
      `Thanks for saying hi, ${u}! 😊 Jump into ${link("general")} anytime, and try today's Bible question in ${link("bible-question")}.`,
    ], m.id), m.author.id);
    console.log("intro", m.author.id);
  }
}

// Prayer requests: a quiet 🙏, nothing more.
const prayer = ch("prayer-requests");
if (prayer) {
  for (const m of (await recent(prayer.id)).filter((m) => m.type === 0 || m.type === 19)) {
    await react(prayer.id, m, "🙏");
    console.log("prayer", m.author.id);
  }
}

// New posts in the #feedback forum (each post is a thread whose first message has the thread's id).
const feedback = ch("feedback");
for (const t of threads.filter((t) => feedback && t.parent_id === feedback.id && idTime(t.id) > RECENT)) {
  const msgs: Msg[] = await api("GET", `/channels/${t.id}/messages?limit=50`);
  if (msgs.some((m) => m.author.id === me.id)) continue;
  const first = msgs.find((m) => m.id === t.id) ?? null;
  if (first?.author.bot || !t.owner_id) continue;
  const u = `<@${t.owner_id}>`;
  await reply(t.id, null, pick([
    `Thank you, ${u}! 🙏 The team reads every post here.`,
    `Thanks for taking the time to write this, ${u}! 🙌 The team reads every post here.`,
    `Thank you for the feedback, ${u}! It really helps us make better games. The team reads every post here.`,
  ], t.id), t.owner_id);
  console.log("feedback", t.id);
}

// Anyone who mentions the bot, in any channel or thread.
const places = [...channels.filter((c) => (c.type === 0 || c.type === 5) && c.name !== "team"), ...threads];
for (const c of places) {
  let msgs: Msg[];
  try { msgs = await recent(c.id); } catch { continue; }
  for (const m of msgs.filter((m) => m.mentions?.some((x) => x.id === me.id))) {
    const u = `<@${m.author.id}>`;
    await react(c.id, m, "👀");
    await reply(c.id, m, `Hi ${u}! 👋 Our games are in ${link("our-games")} and today's Bible question is in ${link("bible-question")}. The team reads the server too, so they'll see your message.`, m.author.id);
    console.log("mention", c.name, m.author.id);
  }
}
// New donors: a donor role added in the audit log, after the last thank-you. A role the
// same person already had earlier in the log (a renewal) isn't thanked again.
if (general) {
  type Entry = { id: string; target_id: string; changes?: { key: string; new_value?: { id: string; name: string }[] }[] };
  const log: Entry[] = ((await api("GET", `/guilds/${GUILD}/audit-logs?action_type=25&limit=100`)) as { audit_log_entries: Entry[] }).audit_log_entries;
  const added = (e: Entry) => (e.changes ?? []).filter((c) => c.key === "$add").flatMap((c) => c.new_value ?? []).map((r) => r.name).filter((n) => DONOR_ROLES.includes(n));
  const thanks = ((await api("GET", `/channels/${general.id}/messages?limit=50`)) as Msg[]).filter((m) => m.author.id === me.id && m.content.startsWith("💛"));
  const since = Math.max(RECENT, thanks[0] ? Date.parse(thanks[0].timestamp) : 0);
  for (const e of [...log].reverse().filter((e) => idTime(e.id) > since)) {
    for (const name of added(e)) {
      if (log.some((x) => x.target_id === e.target_id && idTime(x.id) < idTime(e.id) && added(x).includes(name))) continue;
      const text = pick([
        `💛 Someone just became a **${name}**! Thank you so much: every donation helps us make more games about the Bible.`,
        `💛 We have a new **${name}**! Thank you for helping us make more Bible games. It really means a lot to us.`,
      ], e.id) + (DONATE ? ` Want to help too? <${DONATE}>` : "");
      if (DRY) console.log(`--- thanks in general\n${text}`);
      else await api("POST", `/channels/${general.id}/messages`, { content: text, allowed_mentions: { parse: [] } });
      console.log("donor thanks", name);
    }
  }
}
console.log("done");
