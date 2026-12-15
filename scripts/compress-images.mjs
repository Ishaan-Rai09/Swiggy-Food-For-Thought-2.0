import sharp from "sharp";
import { readdirSync, renameSync } from "node:fs";

const dir = "public/food";
for (const name of readdirSync(dir)) {
  if (!/\.(jpe?g|png)$/i.test(name)) continue;
  const src = `${dir}/${name}`;
  const tmp = `${dir}/tmp-${name}`;
  await sharp(src)
    .resize(800, 800, { fit: "cover" })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(tmp);
  renameSync(tmp, src);
  console.log("compressed", name);
}
