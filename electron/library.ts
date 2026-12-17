import fs from "fs";
import path from "path";
import type { Reference, SkillMeta } from "../shared/types";

type CatalogSkill = SkillMeta & { file: string };

type Catalog = {
  skills: CatalogSkill[];
};

export function resolveSkillsRoot(): string {
  const packaged = path.join(process.resourcesPath, "skills");
  if (fs.existsSync(path.join(packaged, "catalog.json"))) return packaged;
  return path.join(__dirname, "../../resources/skills");
}

export function safeJoin(root: string, relativePath: string): string {
  const base = path.resolve(root);
  const resolved = path.resolve(root, relativePath);
  const relative = path.relative(base, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("技能路径无效。");
  }
  return resolved;
}

function readCatalog(root: string): Catalog {
  return JSON.parse(fs.readFileSync(path.join(root, "catalog.json"), "utf8")) as Catalog;
}

export function bundledSkills(root: string): SkillMeta[] {
  return readCatalog(root).skills.map((item) => ({
    id: item.id,
    name: item.name,
    origin: item.origin,
    sourceUrl: item.sourceUrl,
    license: item.license,
    stars: item.stars,
    starsCheckedOn: item.starsCheckedOn,
    why: item.why,
    filename: path.basename(item.file),
  }));
}

export function bundledSkillText(root: string, id: string): string | null {
  const item = readCatalog(root).skills.find((skill) => skill.id === id);
  if (!item) return null;
  return fs.readFileSync(safeJoin(root, item.file), "utf8");
}

export function builtinReference(root: string): Reference {
  const transcript = fs.readFileSync(safeJoin(root, "builtin/huabingshi.md"), "utf8");
  return {
    id: "builtin-ref-huabingshi",
    title: "新三百六十行——职业画饼师",
    platform: "视频号",
    sourceUrl: "https://weixin.qq.com/sph/AZ2P2wcwEX",
    filePath: "",
    transcript,
    notes: "这是张科已经整理好的分析。应用没有从视频号下载成片。",
    limitation: "视频号分享页通常只有二维码。这里不登录、不下载视频。画面和台词以这份分析为准。",
    builtin: true,
    createdAt: "2026-12-15T00:00:00.000Z",
  };
}
