import { readFileSync, writeFileSync } from "node:fs";

const files = ["scripts/smoke.mjs", "scripts/mobile-check.mjs", "scripts/visual.mjs"];
for (const file of files) {
  let src = readFileSync(file, "utf8");
  // escaped regex slashes: \/organiser -> \/demo\/organiser
  src = src.replace(/\\\/(organiser|student|restaurant)\b/g, "\\/demo\\/$1");
  // plain paths not already prefixed
  src = src.replace(/(?<!demo)\/(organiser|student|restaurant)\b/g, "/demo/$1");
  writeFileSync(file, src);
}
console.log("scripts prefixed");
