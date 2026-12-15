import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import ico from "png-to-ico";
import { NtExecutable, NtExecutableResource, Resource, Data } from "resedit";
const png = await sharp("mark.svg").png().toBuffer();
writeFileSync("orbit.png", png);
const icon = Data.IconFile.from(
  await ico(
    await Promise.all(
      [16, 24, 32, 48, 64, 128, 256].map((n) =>
        sharp(png).resize(n).png().toBuffer(),
      ),
    ),
  ),
);
const exe = NtExecutable.from(
  readFileSync("node_modules/electron/dist/electron.exe"),
  { ignoreCert: true },
);
const res = NtExecutableResource.from(exe);
for (const g of Resource.IconGroupEntry.fromEntries(res.entries)) {
  Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    g.id,
    g.lang,
    icon.icons.map((i) => i.data),
  );
}
res.outputResource(exe);
writeFileSync("node_modules/Orbit.exe", Buffer.from(exe.generate()));
