import path from "path";
import mammoth from "mammoth";

const MAX_CHARS = 200_000;

export async function extractSkillText(filename: string, data: Buffer): Promise<string> {
  const ext = path.extname(filename).toLowerCase();
  let text = "";
  if (ext === ".docx") {
    const result = await mammoth.extractRawText({ buffer: data });
    text = result.value;
  } else if (ext === ".md" || ext === ".txt" || ext === ".markdown") {
    text = data.toString("utf8").replace(/^\uFEFF/, "");
  } else {
    throw new Error("只支持 Markdown、txt 和 docx。");
  }
  text = text.trim();
  if (!text) throw new Error("这个文件里没有可读的文字。");
  const chars = Array.from(text);
  if (chars.length > MAX_CHARS) return chars.slice(0, MAX_CHARS).join("");
  return text;
}

export function skillTitle(filename: string, text: string): string {
  const heading = text.match(/^#{1,3}\s+(.+)$/m)?.[1]?.trim();
  if (heading) return heading.slice(0, 80);
  return path.basename(filename, path.extname(filename)).slice(0, 80);
}
