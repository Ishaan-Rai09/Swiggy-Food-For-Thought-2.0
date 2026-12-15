import { readFileSync, writeFileSync } from "node:fs";
for (const f of ["scripts/smoke.mjs", "scripts/mobile-check.mjs", "scripts/visual.mjs"]) {
  let s = readFileSync(f, "utf8");
  s = s.replace(/\\\/demo\\\/demo/g, "\\/demo");
  s = s.replace(/\/demo\/demo\//g, "/demo/");
  writeFileSync(f, s);
}
console.log("fixed");
