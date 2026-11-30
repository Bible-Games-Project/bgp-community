// Puts the art in tools/discord/art/ on the bot: avatar (the owner's icon, icon.png),
// profile banner (banner.png, a gradient in the icon's colors) and the bot
// application's icon. The server icon is the owner's company logo, set by the
// owner: never replace it.
//
//   bun tools/discord/art.ts
import fs from "node:fs";
import { api } from "./discord";

const uri = (file: string) => `data:image/png;base64,${fs.readFileSync(`${import.meta.dir}/art/${file}`).toString("base64")}`;
await api("PATCH", "/users/@me", { avatar: uri("icon.png"), banner: uri("banner.png") });
console.log("bot avatar and banner");
await api("PATCH", "/applications/@me", { icon: uri("icon.png") });
console.log("application icon");
