// Shared bits for the Discord tools: the server, the Steam page and a small
// REST client that waits when Discord rate-limits. The bot token comes from
// DISCORD_BOT_TOKEN and is never written anywhere.
export const GUILD = "1576523586905309264"; // Bible Games Project
export const STEAM = "https://store.steampowered.com/app/4102420/Exodus_Survivors/";

// Our games, as shown in #welcome and #our-games. `links`: [store, url]; without
// links `where` is shown instead; a store with an empty url is shown as plain text. `wishlist`: not out yet, on Steam's wishlist.
// `profile`: its Upload-Post brand, which posts one reel a day (its reels feed the question of the day).
// `announce`: how often daily.ts announces its reel in #announcements (owner's choice, 2026-12-09:
// True Christ every day, Eden to Heaven now and then, Exodus Survivors never). Without it: never.
export const GAMES: { name: string; emoji: string; where: string; links: [string, string][]; wishlist?: boolean; profile?: string; announce?: "daily" | "sometimes" }[] = [
  { name: "Didactic Jesus Game", emoji: "✝️", where: "Steam, Google Play and the App Store", links: [["Steam", "https://store.steampowered.com/app/2138140/Didactic_Jesus_Game/"], ["Google Play", ""], ["App Store", ""]] },
  { name: "The Lost Sheep", emoji: "🐑", where: "Steam, Google Play and the App Store", links: [["Steam", "https://store.steampowered.com/app/2298350/The_Lost_Sheep/"], ["Google Play", ""], ["App Store", ""]] },
  { name: "Bible Unlocked", emoji: "📖", where: "Google Play and the App Store", links: [] },
  { name: "True Christ", emoji: "👑", where: "Steam", links: [["Steam", "https://store.steampowered.com/app/4244150/True_Christ/"]], wishlist: true, profile: "Brand_3_PolygonBible", announce: "daily" },
  { name: "Eden to Heaven", emoji: "🌿", where: "Steam page coming very soon", links: [], wishlist: true, profile: "Brand_1_RPG", announce: "sometimes" },
  { name: "Exodus Survivors", emoji: "🏜️", where: "Steam", links: [["Steam", STEAM]], wishlist: true, profile: "Brand_2_BibleFun" },
];

// The donations page on the owner's website (it gives the donor roles). Empty: not
// known yet, so the "Support us" texts are left out.
export const DONATE = "";
// The donor roles the website gives, lowest to highest.
export const DONOR_ROLES = ["Friend", "Supporter", "Patron", "Benefactor", "Pillar", "Co-Creator"];

// Steam links posted on Discord carry utm_source=discord and a campaign (the place
// in Discord), so Steamworks' UTM traffic report shows the visits and wishlists
// that come from the server.
export function steamLink(url: string, campaign: string): string {
  if (!url.includes("store.steampowered.com")) return url;
  const u = new URL(url);
  u.searchParams.set("utm_source", "discord");
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}

// Snowflake ids carry their creation time.
export const idTime = (id: string) => Number(BigInt(id) >> 22n) + 1420070400000;

const TOKEN = process.env.DISCORD_BOT_TOKEN;
if (!TOKEN) throw new Error("DISCORD_BOT_TOKEN is not set");

export async function api(method: string, path: string, body?: unknown): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(`https://discord.com/api/v10${path}`, {
      method,
      headers: { Authorization: `Bot ${TOKEN}`, ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 && i < 5) {
      const b = await r.json().catch(() => ({}));
      await new Promise((ok) => setTimeout(ok, ((b as { retry_after?: number }).retry_after ?? 2) * 1000 + 250));
      continue;
    }
    if (r.status === 204) return null;
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(out).slice(0, 400)}`);
    return out;
  }
}
