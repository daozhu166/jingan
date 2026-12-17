import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "dist/pages");
const docs = path.join(root, "docs");
const keep = new Set(["安装与使用.md", "技能来源.md"]);

for (const name of readdirSync(docs)) {
  if (keep.has(name)) continue;
  rmSync(path.join(docs, name), { recursive: true, force: true });
}

for (const name of readdirSync(from)) {
  cpSync(path.join(from, name), path.join(docs, name), { recursive: true });
}
writeFileSync(path.join(docs, ".nojekyll"), "");
mkdirSync(docs, { recursive: true });
console.log("GitHub Pages files are in docs/");
