// Puts the art in tools/discord/art/ on the bot (avatar and profile banner).
// The server icon is the owner's company logo, set by the owner: never replace it.
//
//   bun tools/discord/art.ts
import fs from "node:fs";
import { api } from "./discord";

const uri = (file: string, type: string) => `data:${type};base64,${fs.readFileSync(`${import.meta.dir}/art/${file}`).toString("base64")}`;
await api("PATCH", "/users/@me", { avatar: uri("icon.png", "image/png"), banner: uri("banner.jpg", "image/jpeg") });
console.log("bot avatar and banner");
