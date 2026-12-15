import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const roots = ["app", "components"];
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (full.endsWith(".tsx")) files.push(full);
  }
}
roots.forEach(walk);

let changed = 0;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const out = src
    .split("\n")
    .map((line) => {
      if (!line.includes("grid gap-")) return line;
      if (!line.includes("grid-cols")) return line;
      if (line.includes("grid-cols-1")) return line;
      return line.replace("grid gap-", "grid grid-cols-1 gap-");
    })
    .join("\n");
  if (out !== src) {
    writeFileSync(file, out);
    changed++;
  }
}
console.log(`updated ${changed} files`);
