// PNG di Blender -> WebP per la landing: node design/export.mjs <cartella-dei-render>
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const out = "src/assets/3d";
mkdirSync(out, { recursive: true });
for (const name of ["brace-left", "brace-right", "step-1", "step-2", "step-3", "drawer", "extension"]) {
  const { size } = await sharp(`${process.argv[2]}/${name}.png`).webp({ quality: 88, effort: 6 }).toFile(`${out}/${name}.webp`);
  console.log(name, `${Math.round(size / 1024)} KB`);
}
