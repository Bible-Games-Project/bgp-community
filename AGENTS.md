# bgp-community

Community tools for Bible Games Project: the Discord server tools and a simple landing page.

## Layout

- `site/`: the landing page (`index.html`, `style.css`). `bun run build` bundles it into `dist/`.
- `tools/discord/`: the Discord server tools (moved from exodus-serpent-saga on 2026-11-29).
- `.github/workflows/discord-daily.yml`: the nightly Discord post.

## Discord

- Discord server (Bible Games Project, bot token in `DISCORD_BOT_TOKEN`, needs discord.com allowed): `bun tools/discord/setup.ts` creates the channels, rules, welcome screen and AutoMod (only what is missing); `tools/discord/discord.ts` holds the server id, the games list and a REST helper; `bun tools/discord/art.ts` sets the bot avatar/banner from `tools/discord/art/` (the server icon is the owner's company logo: never replace it).
- `tools/discord/daily.ts` (run nightly at 23:30 UTC by `.github/workflows/discord-daily.yml`, secrets `DISCORD_BOT_TOKEN` and `UPLOAD_POST_BGP_API_KEY`) posts the Bible question of the day from `questions.json` and announces the reel each game posted that day (every `GAMES` entry with an Upload-Post `profile`: Eden to Heaven `Brand_1_RPG`, True Christ `Brand_3_PolygonBible`, Exodus Survivors `Brand_2_BibleFun`). `bun tools/discord/daily.ts --dry` prints instead of posting.
- Permanent invite: https://discord.gg/fY465r2kDx
- `questions.json` index 0 (the burning bush) was posted by hand on 2026-11-29.
- The workflow needs the repository secrets `DISCORD_BOT_TOKEN` and `UPLOAD_POST_BGP_API_KEY` in this repo.
- Only discord.com is reachable from the build server (cdn.discordapp.com is not).

### Owner's rules

- The Discord server is English only.
- Never replace the server icon: it is the owner's company logo. `art.ts` only sets the bot's avatar and banner.
- Social bios and reel descriptions link only to Steam, never to the Discord (the Discord is linked from the Steam pages).
- Daily reels per brand on Upload-Post (key `UPLOAD_POST_BGP_API_KEY`, header `Authorization: Apikey <key>`; history `limit` must be 20 or 50): `Brand_1_RPG` = Eden to Heaven (~16:52 UTC), `Brand_3_PolygonBible` = True Christ (~20:00 UTC), `Brand_2_BibleFun` = Exodus Survivors (23:00 UTC).
