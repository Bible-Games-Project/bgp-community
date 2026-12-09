// Sets up the Bible Games Project Discord server through the bot (token in
// DISCORD_BOT_TOKEN, never written anywhere). Safe to run again: it only creates
// what is missing (channels by name) and only posts a pinned text in a channel
// that has none from the bot yet (or updates the bot's text when it changed).
//
//   bun tools/discord/setup.ts
import { api, GUILD, GAMES, STEAM, DONATE, steamLink } from "./discord";

const TEXT = 0, VOICE = 2, CATEGORY = 4, NEWS = 5, FORUM = 15;
const SEND = 1n << 11n, VIEW = 1n << 10n, REACT = 1n << 6n, THREAD_SEND = 1n << 38n;
const readOnly = (everyone: string) => [{ id: everyone, type: 0, deny: String(SEND), allow: String(REACT) }];
const hidden = (everyone: string) => [{ id: everyone, type: 0, deny: String(VIEW) }];

type Ch = { id: string; name: string; type: number; parent_id: string | null };
const everyone = GUILD;
let channels: Ch[] = await api("GET", `/guilds/${GUILD}/channels`);
const find = (name: string, type?: number) => channels.find((c) => c.name.toLowerCase() === name.toLowerCase() && (type == null || c.type === type));

async function ensure(name: string, type: number, extra: Record<string, unknown> = {}, rename: string[] = []): Promise<Ch> {
  let c = find(name, type) ?? rename.map((n) => find(n, type)).find(Boolean);
  if (c) {
    c = await api("PATCH", `/channels/${c.id}`, { name, ...extra });
  } else {
    c = await api("POST", `/guilds/${GUILD}/channels`, { name, type, ...extra });
  }
  channels = [...channels.filter((x) => x.id !== c!.id), c!];
  console.log("channel", type, name);
  return c!;
}

// The team (Founder and Team roles) sees the hidden #team channel too.
const rolesAtStart: { name: string; id: string }[] = await api("GET", `/guilds/${GUILD}/roles`);
const staff = rolesAtStart.filter((r) => r.name === "Founder" || r.name === "Team").map((r) => ({ id: r.id, type: 0, allow: String(VIEW | SEND) }));

// 1. Community features need a rules channel, an updates channel for Discord's
// notices, a verified-email requirement and the media filter.
const start = await ensure("📌 START HERE", CATEGORY, { position: 0 }, ["Canales de texto"]);
const rules = await ensure("rules", TEXT, { parent_id: start.id, position: 1, topic: "How we treat each other here.", permission_overwrites: readOnly(everyone) });
const team = await ensure("team", TEXT, { parent_id: start.id, position: 9, topic: "Team only: Discord notices and moderation.", permission_overwrites: [...hidden(everyone), ...staff] });
await api("PATCH", `/guilds/${GUILD}`, {
  verification_level: 1, explicit_content_filter: 2, default_message_notifications: 1,
  features: ["COMMUNITY"], rules_channel_id: rules.id, public_updates_channel_id: team.id,
  preferred_locale: "en-US",
  description: "Games about the stories of the Bible. News, Bible questions and a kind place to talk about them.",
});
console.log("community on");

// 2. Channels. Few on purpose while the community is small (owner's choice, 2026-12-08):
// two sections and eight channels; empty channels make a server look dead. The rest
// wait, hidden with their messages, in "🗄️ LATER" (reopen them at around 30-50 members).
const welcome = await ensure("welcome", TEXT, { parent_id: start.id, position: 0, topic: "Start here: who we are and what to do first.", permission_overwrites: readOnly(everyone) });
let news: Ch;
try { news = await ensure("announcements", NEWS, { parent_id: start.id, position: 2, topic: "New games, updates and videos.", permission_overwrites: readOnly(everyone) }); }
catch { news = await ensure("announcements", TEXT, { parent_id: start.id, position: 2, topic: "New games, updates and videos.", permission_overwrites: readOnly(everyone) }); }
const ourGames = await ensure("our-games", TEXT, { parent_id: start.id, position: 3, topic: "All our games and where to get them.", permission_overwrites: readOnly(everyone) }, ["play-the-demos"]);

const community = await ensure("💬 COMMUNITY", CATEGORY, { position: 1 });
const general = await ensure("general", TEXT, { parent_id: community.id, position: 0, topic: "Say hi, tell us who you are, and chat about anything: the Bible, our games, your day (family-friendly)." });
const question = await ensure("bible-question", TEXT, { parent_id: community.id, position: 1, topic: "A new Bible question every day. Answer in the thread, no spoilers in the channel!",
  permission_overwrites: [{ id: everyone, type: 0, deny: String(SEND), allow: String(REACT | THREAD_SEND) }] });
await ensure("games-chat", TEXT, { parent_id: community.id, position: 2, topic: "Talk about any of our games: tips, favourite moments, questions." }, ["exodus-survivors"]);
let feedback: Ch;
const feedbackTopic = "Played one of our games? Tell us what you liked, what was hard and what broke. One post per idea or bug.";
try {
  feedback = await ensure("feedback", FORUM, {
    parent_id: community.id, position: 3, topic: feedbackTopic,
    available_tags: [{ name: "Bug", emoji_name: "🐞" }, { name: "Idea", emoji_name: "💡" }, { name: "Loved it", emoji_name: "❤️" }, { name: "Too hard", emoji_name: "😵" }],
  });
} catch { feedback = await ensure("feedback", TEXT, { parent_id: community.id, position: 3, topic: feedbackTopic }); }

const later = await ensure("🗄️ LATER", CATEGORY, { position: 9, permission_overwrites: hidden(everyone) });
await ensure("bible-talk", TEXT, { parent_id: later.id, position: 0, topic: "Questions and thoughts about the Bible. Everyone is welcome, with grace.", permission_overwrites: hidden(everyone) });
await ensure("prayer-requests", TEXT, { parent_id: later.id, position: 1, topic: "Share what you'd like prayer for, and pray for others. Be kind.", permission_overwrites: hidden(everyone) });
await ensure("introduce-yourself", TEXT, { parent_id: later.id, position: 2, topic: "Who are you, where are you from, and what's your favourite Bible story?", permission_overwrites: hidden(everyone) });
await ensure("Hangout", VOICE, { parent_id: later.id, position: 3, permission_overwrites: hidden(everyone) }, ["General"]);
// Sections emptied by the move, and the server is English only (owner's choice).
for (const c of channels.filter((c) => c.name === "español" || (c.type === CATEGORY && ["🎮 GAMES", "📖 BIBLE", "🔊 VOICE", "Canales de voz"].includes(c.name) && !channels.some((x) => x.parent_id === c.id)))) {
  await api("DELETE", `/channels/${c.id}`);
  console.log("deleted", c.name);
}

await api("PATCH", `/guilds/${GUILD}`, { system_channel_id: general.id, system_channel_flags: 0 });

// 3. Welcome screen (shown to every new member).
await api("PATCH", `/guilds/${GUILD}/welcome-screen`, {
  enabled: true,
  description: "Games about the stories of the Bible, and a kind place to talk about them.",
  welcome_channels: [
    { channel_id: welcome.id, description: "Start here", emoji_name: "👋" },
    { channel_id: ourGames.id, description: "Our games", emoji_name: "🎮" },
    { channel_id: question.id, description: "Today's Bible question", emoji_name: "📖" },
    { channel_id: general.id, description: "Say hello", emoji_name: "🙋" },
  ],
});
console.log("welcome screen");

// 4. AutoMod: spam, mass mentions, slurs/sexual/profanity and invites to other servers.
// People who manage the server (the team, the bot) are never blocked.
const rulesNow: { name: string }[] = await api("GET", `/guilds/${GUILD}/auto-moderation/rules`);
const block = [{ type: 1, metadata: { custom_message: "This message was blocked by our rules. Please keep it kind and family-friendly." } }];
const auto = [
  { name: "Spam", trigger_type: 3, actions: [{ type: 1, metadata: {} }] },
  { name: "Mass mentions", trigger_type: 5, trigger_metadata: { mention_total_limit: 5, mention_raid_protection_enabled: true }, actions: block },
  { name: "Bad words", trigger_type: 4, trigger_metadata: { presets: [1, 2, 3] }, actions: block },
  { name: "Invites to other servers", trigger_type: 1, trigger_metadata: { keyword_filter: ["*discord.gg/*", "*discord.com/invite/*"] }, actions: block },
];
for (const r of auto) {
  if (rulesNow.some((x) => x.name === r.name)) continue;
  await api("POST", `/guilds/${GUILD}/auto-moderation/rules`, { ...r, event_type: 1, enabled: true });
  console.log("automod", r.name);
}

// 5. Roles.
const roles: { name: string; id: string }[] = await api("GET", `/guilds/${GUILD}/roles`);
const role = async (name: string, color: number, hoist: boolean) =>
  roles.find((r) => r.name === name) ?? (await api("POST", `/guilds/${GUILD}/roles`, { name, color, hoist, mentionable: true }));
await role("Founder", 0xe6004c, true); // Joan Sabé and his brother, the creators; above Team in the list
await role("Team", 0xffc93c, true);
await role("Tester", 0x4fc3f7, true);
await role("Bible Scholar", 0xf1c40f, true); // given each Sunday by daily.ts to the week's best answerers

// 6. The texts, pinned (only where the bot has not posted yet).
const me: { id: string } = await api("GET", "/users/@me");
async function post(ch: Ch, content: string, pin = true) {
  const last: { id: string; content: string; author: { id: string } }[] = await api("GET", `/channels/${ch.id}/messages?limit=50`);
  const mine = last.filter((m) => m.author.id === me.id).at(-1); // the oldest one
  if (mine) {
    if (mine.content !== content) { await api("PATCH", `/channels/${ch.id}/messages/${mine.id}`, { content }); console.log("updated in", ch.name); }
    return;
  }
  const m: { id: string } = await api("POST", `/channels/${ch.id}/messages`, { content, allowed_mentions: { parse: [] } });
  if (pin) await api("PUT", `/channels/${ch.id}/pins/${m.id}`);
  console.log("posted in", ch.name);
}

const gameLine = (g: (typeof GAMES)[number], campaign: string) =>
  `${g.emoji} **${g.name}**: ${g.links.length ? g.links.map(([where, url]) => (url ? `[${where}](<${steamLink(url, campaign)}>)` : where)).join(" · ") : g.where}`;
const out = GAMES.filter((g) => !g.wishlist), soon = GAMES.filter((g) => g.wishlist);
const support = DONATE ? `

**Support us 💛**
We're two brothers making these games, together with the donors who support us. If you'd like to help us make more, you can donate here: <${DONATE}>
Donors get their own role on this server; the page shows what each level gives.` : "";
const gamesText = (campaign: string) => `**Play now**
${out.map((g) => gameLine(g, campaign)).join("\n")}

**Coming soon: add them to your Steam wishlist**
${soon.map((g) => gameLine(g, campaign)).join("\n")}`;

await post(welcome, `# Welcome to Bible Games Project! 👋
We make video games about the stories of the Bible, so more people can discover them in a fun way.

${gamesText("welcome")}

**Start here**
1. Read the <#${rules.id}>.
2. Say hello in <#${general.id}> and tell us a bit about you.
3. Play one of our games and tell us what you think in <#${feedback.id}>.
4. Answer today's question in <#${question.id}>: the best answerers of each week become **Bible Scholar**.

News about our games goes to <#${news.id}>.${support}`);

await post(rules, `# Rules
1. **Be kind.** Disagreeing is fine; insults, harassment and hate are not.
2. **Keep it family-friendly.** No sexual, violent or shocking content.
3. **No spam, scams or ads.** Ask the team before sharing your own projects.
4. **Talk about faith with grace.** People of every background are welcome here. Share, ask and listen; nobody needs to win an argument.
5. **Use the right channel**, and please write in English so everyone can join in.
6. **Follow Discord's Terms of Service and Community Guidelines.**

The team may remove messages or members that break these rules. Thank you for making this a good place! 🙏`);

await post(ourGames, `# Our games 🎮
${gamesText("our-games")}

Played one? Tell us what you liked, what was hard and what broke in <#${feedback.id}>. Every message is read by the team. Demos and test builds will be posted here too: ask for the **Tester** role in <#${general.id}> to try them first.${support}`);

await post(news, `# Hello, world! 📣
The Bible Games Project community is open. Here you'll find news about our games, new releases and the videos we publish every day.

Wishlist **Exodus Survivors** on Steam: ${steamLink(STEAM, "announcements")}`, false);

console.log("done");
