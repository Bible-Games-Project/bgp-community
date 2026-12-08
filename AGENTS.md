# bgp-community

Community tools for Bible Games Project: the Discord server tools and a simple landing page.

## Layout

- `site/`: the landing page (`index.html`, `style.css`). `bun run build` bundles it into `dist/`.
- `tools/discord/`: the Discord server tools (moved from exodus-serpent-saga on 2026-11-29).
- `.github/workflows/discord-daily.yml`: the nightly Discord post. `.github/workflows/discord-replies.yml`: the hourly automatic replies, plus `daily.ts --catch-up`, which does the nightly post if GitHub skipped it (it skipped the night of 2026-11-30). A real run of `daily.ts` does nothing between 12:00 and 23:30 UTC, whoever starts it (on 2026-12-07 a run at 13:06 posted question #9 before the day's reels).

## Discord

- Discord server (Bible Games Project, bot token in `DISCORD_BOT_TOKEN`, needs discord.com allowed): `bun tools/discord/setup.ts` creates the channels, rules, welcome screen and AutoMod (only what is missing); `tools/discord/discord.ts` holds the server id, the games list and a REST helper; `bun tools/discord/art.ts` sets the bot avatar, profile banner and application icon from `tools/discord/art/` (`icon.png` is the owner's icon, `banner.png` a gradient in its colors; the owner rejected the earlier Bible-and-controller art, keep to their icon and its colors). The server icon is the owner's company logo: never replace it.
- `tools/discord/daily.ts` (run nightly at 23:41 UTC, with backup runs at 01:23 and 03:07 because GitHub starts scheduled runs late, by `.github/workflows/discord-daily.yml`, secrets `DISCORD_BOT_TOKEN` and `UPLOAD_POST_BGP_API_KEY`) posts the Bible question of the day and announces the reel each game posted that day (every `GAMES` entry with an Upload-Post `profile`: Eden to Heaven `Brand_1_RPG`, True Christ `Brand_3_PolygonBible`, Exodus Survivors `Brand_2_BibleFun`). `bun tools/discord/daily.ts --dry` prints instead of posting.
- The question of the day (#bible-question) is numbered and multiple choice, answered with 🇦 🇧 🇨 reactions; the right letter of question N is `letterOf(N)` in `daily.ts`, so nothing is stored. It comes from one of the day's reels (one game a day, in turn: "in which book of the Bible is this story?", from the reel's reference); without a usable reel, from `questions.json` (`options[0]` is the right one, `mq` the multiple-choice wording). The next night the bot posts the answer and names (pings) everyone who reacted with only the right letter, in lines starting with 🎉; on Sundays it counts those lines since the last leaderboard, posts the weekly leaderboard and gives the **Bible Scholar** role to the best (taken back from last week's, listed in the 👑 line). `bun tools/discord/daily.ts --dry --force` shows tonight's question even if today's is out.
- `tools/discord/replies.ts` (hourly, no AI, no Message Content intent): 👋 and a welcome for joins in #general and posts in #introduce-yourself, a thank-you in new #feedback posts, only a 🙏 reaction on #prayer-requests, help text when someone mentions the bot. The bot's own reaction marks a message as handled.
- Every Steam link the bot posts goes through `steamLink(url, campaign)` (`utm_source=discord`), so Steamworks' UTM report shows the traffic from Discord. After changing the texts in `setup.ts`, run it to update the pinned messages.
- The bot account is named **Bible Games Project** (the owner doesn't want "bot" in its name or texts: it looks untrustworthy). Discord's APP tag next to the name can't be removed. The application and the bot's managed role are also named "Bible Games Project" (the owner renamed them: the API can't rename the application, and the bot can't rename its own role).
- The owner is Joan Sabé (Discord user `1489242340488118313`, the server owner; until 2026-12-08 his account's display name was also "Bible Games Project" and people mentioned him instead of the bot; it is now "Joan Sabé · Founder"). He created the games with his brother: both get the **Founder** role (red #e6004c, hoisted, right under the bot's role, above Team). The bot can't change the server owner's nickname or display name: he sets them himself (once he renamed the server by mistake instead).
- The donor roles Friend, Supporter, Patron, Benefactor, Pillar and Co-Creator (lowest to highest) come from the donations page on the owner's website, not from this repo: don't rename or reorder them. "Co-Creator" is a donor tier, not the creators. The website (bgp-biblegamesproject-website) uses the same bot: it posts notices in #team and sets the application's Interactions Endpoint URL to https://bgp-biblegamesproject-website.pages.dev/api/discord/interactions (Accept/Reject buttons). Never regenerate the bot token or the Client Secret without telling the owner, and don't change the Interactions Endpoint URL.
- Channels (owner's choice 2026-12-08, few on purpose while the community is small): 📌 START HERE = #welcome, #rules, #announcements, #our-games, #team (hidden, Founder and Team see it); 💬 COMMUNITY = #general (also for introductions), #bible-question, #games-chat, #feedback (forum). #bible-talk, #prayer-requests, #introduce-yourself and the Hangout voice channel wait hidden in "🗄️ LATER" with their messages; reopen them at around 30-50 members (and point the welcome texts back to #introduce-yourself). Don't link hidden channels in texts.
- Permanent invite: https://discord.gg/fY465r2kDx
- `questions.json` index 0 (the burning bush) was posted by hand on 2026-11-29.
- The workflow needs the repository secrets `DISCORD_BOT_TOKEN` and `UPLOAD_POST_BGP_API_KEY` in this repo.
- Only discord.com is reachable from the build server (cdn.discordapp.com is not).

### Owner's rules

- The Discord server is English only.
- Never replace the server icon: it is the owner's company logo. `art.ts` only sets the bot's avatar and banner.
- Social bios and reel descriptions link only to Steam, never to the Discord (the Discord is linked from the Steam pages).
- Daily reels per brand on Upload-Post (key `UPLOAD_POST_BGP_API_KEY`, header `Authorization: Apikey <key>`; history `limit` must be 20 or 50): `Brand_1_RPG` = Eden to Heaven (~16:52 UTC), `Brand_3_PolygonBible` = True Christ (~20:00 UTC), `Brand_2_BibleFun` = Exodus Survivors (23:00 UTC).
