import { cpSync, copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
if (process.platform !== "win32")
  throw Error("Build the portable Windows app on Windows.");
const runtime = dirname(createRequire(import.meta.url)("electron"));
await import("./brand.mjs");
const dest = join("dist", "Orbit");
const app = join(dest, "resources", "app");
mkdirSync(app, { recursive: true });
cpSync(runtime, dest, {
  recursive: true,
  filter: (src) => !src.endsWith("electron.exe"),
});
copyFileSync("node_modules/Orbit.exe", join(dest, "Orbit.exe"));
for (const file of [
  "package.json",
  "index.js",
  "scan.js",
  "history.js",
  "bridge.js",
  "ui.js",
  "profile.js",
  "profile-sync.js",
  "style.css",
  "orbit.png",
  "index.html",
]) {
  copyFileSync(file, join(app, file));
}
console.log("Created dist/Orbit/Orbit.exe");
