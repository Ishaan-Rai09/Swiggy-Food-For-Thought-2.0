import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

const files = [
  ...walk("app/demo"),
  "components/shell/app-shell.tsx",
  "components/shell/app-shell-loader.tsx",
];

for (const file of files) {
  let src = readFileSync(file, "utf8");
  const before = src;
  src = src.replace(/(["'`])\/(organiser|student|restaurant)\b/g, "$1/demo/$2");
  if (file.endsWith("app-shell.tsx")) {
    src = src.replace(/href="\/"/g, 'href="/demo"');
  }
  if (file.endsWith("demo/page.tsx")) {
    src = src.replace(/href="\/"/g, 'href="/demo"');
  }
  if (before !== src) {
    writeFileSync(file, src);
    console.log("updated", file);
  }
}
