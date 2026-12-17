export type Cue = { start: number; end: number; text: string };

export function decodeHtml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function metaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeHtml(match[1]);
  }
  return "";
}

export function parseHtmlMeta(html: string): { title: string; description: string; siteName: string } {
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "";
  return {
    title: metaContent(html, "og:title") || metaContent(html, "twitter:title") || decodeHtml(titleTag),
    description:
      metaContent(html, "og:description") ||
      metaContent(html, "description") ||
      metaContent(html, "twitter:description"),
    siteName: metaContent(html, "og:site_name"),
  };
}

export function pageNeedsLogin(html: string, status: number): string | null {
  if (status === 401 || status === 403 || status === 429) {
    return `公开页面返回 ${status}。没有继续尝试登录、Cookie 或私有接口。`;
  }
  const meta = parseHtmlMeta(html);
  const head = html.slice(0, 8000);
  const wall = /扫码登录|请使用微信|请在微信中打开|环境异常|验证码拦截|captcha|verify you are human/i.test(head);
  if (wall && !meta.title) {
    return "页面要求扫码或登录，没有可用的公开标题。请上传视频文件，或粘贴字幕、口播稿。";
  }
  return null;
}

function clockToSeconds(value: string): number {
  const match = value.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const fraction = match[4].padEnd(3, "0").slice(0, 3);
  return hours * 3600 + minutes * 60 + seconds + Number(fraction) / 1000;
}

export function parseSrt(text: string): Cue[] {
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter((line) => line.trim() && !/^\d+$/.test(line.trim()));
    const timing = lines.find((line) => line.includes("-->"));
    if (!timing) continue;
    const [startRaw, endRaw] = timing.split("-->");
    const spoken = lines.filter((line) => line !== timing).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!spoken) continue;
    cues.push({ start: clockToSeconds(startRaw), end: clockToSeconds(endRaw), text: spoken });
  }
  return cues;
}

export function parseVtt(text: string): Cue[] {
  return parseSrt(text.replace(/^WEBVTT[^\n]*\n+/i, "").replace(/^\d+\n/gm, ""));
}

export function parseAss(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("Dialogue:")) continue;
    const parts = line.split(",");
    if (parts.length < 10) continue;
    const start = clockToSeconds(parts[1]);
    const end = clockToSeconds(parts[2]);
    const spoken = parts.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/g, " ").trim();
    if (spoken) cues.push({ start, end, text: spoken });
  }
  return cues;
}

export function parseSubtitle(filename: string, text: string): Cue[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ass") || lower.endsWith(".ssa")) return parseAss(text);
  if (lower.endsWith(".vtt")) return parseVtt(text);
  if (lower.endsWith(".srt")) return parseSrt(text);
  return [];
}

export function structureNotes(cues: Cue[]): string {
  if (!cues.length) return "";
  const beats: Cue[][] = [];
  let current: Cue[] = [];
  let previousEnd = cues[0].start;
  for (const cue of cues) {
    if (current.length && cue.start - previousEnd > 1.2) {
      beats.push(current);
      current = [];
    }
    current.push(cue);
    previousEnd = Math.max(previousEnd, cue.end);
  }
  if (current.length) beats.push(current);
  return beats
    .slice(0, 40)
    .map((beat, index) => {
      const text = beat.map((cue) => cue.text).join(" ").replace(/\s+/g, " ").slice(0, 48);
      return `${index + 1}. ${formatClock(beat[0].start)}–${formatClock(beat[beat.length - 1].end)} ${text}`;
    })
    .join("\n");
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const remain = whole % 60;
  return `${minutes}:${String(remain).padStart(2, "0")}`;
}

function findBytes(buffer: Uint8Array, needle: number[], from: number): number {
  outer: for (let index = from; index <= buffer.length - needle.length; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (buffer[index + offset] !== needle[offset]) continue outer;
    }
    return index;
  }
  return -1;
}

export function mp4DurationSeconds(buffer: Uint8Array): number | null {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const needle = [0x6d, 0x76, 0x68, 0x64];
  let from = 0;
  while (from < buffer.length) {
    const at = findBytes(buffer, needle, from);
    if (at < 0 || at + 24 > buffer.length) return null;
    const version = buffer[at + 4];
    if (version === 0) {
      const timescale = view.getUint32(at + 16, false);
      const duration = view.getUint32(at + 20, false);
      if (timescale > 0 && timescale < 1_000_000 && duration > 0) return duration / timescale;
    }
    if (version === 1 && at + 36 <= buffer.length) {
      const timescale = view.getUint32(at + 20, false);
      const high = view.getUint32(at + 24, false);
      const low = view.getUint32(at + 28, false);
      const duration = high * 2 ** 32 + low;
      if (timescale > 0 && timescale < 1_000_000 && duration > 0) return duration / timescale;
    }
    from = at + 4;
  }
  return null;
}

export type VideoPlan = {
  ok: boolean;
  platform: string;
  mode: "public-html" | "youtube-public" | "bilibili-public";
  caution: string;
  reason?: string;
};

export function planVideoUrl(raw: string): VideoPlan {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, platform: "", mode: "public-html", caution: "", reason: "这不是一个有效的链接。" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, platform: "", mode: "public-html", caution: "", reason: "只读取 http 或 https 的公开页面。" };
  }
  const host = url.hostname.toLowerCase();
  if (host.includes("weixin.qq.com") || host.includes("wechat.com")) {
    return {
      ok: true,
      platform: "视频号",
      mode: "public-html",
      caution: "视频号分享页经常只显示二维码。这里只看公开页面上的标题和说明，不登录、不带 Cookie、不调用私有接口。若页面要扫码，请上传视频或粘贴口播稿。",
    };
  }
  if (host.includes("douyin.com") || host.includes("iesdouyin.com")) {
    return {
      ok: true,
      platform: "抖音",
      mode: "public-html",
      caution: "只读取分享页的公开标题和说明，不使用签名接口。拿不到字幕时，请上传文件或粘贴口播稿。",
    };
  }
  if (host.includes("youtube.com") || host === "youtu.be") {
    return {
      ok: true,
      platform: "YouTube",
      mode: "youtube-public",
      caution: "使用公开的 oEmbed。字幕只在不需要登录的公开地址能拿到时才附上，不下载视频文件。",
    };
  }
  if (host.includes("bilibili.com") || host === "b23.tv") {
    return {
      ok: true,
      platform: "哔哩哔哩",
      mode: "bilibili-public",
      caution: "只请求公开的视频信息，不附带 Cookie，也不下载视频。",
    };
  }
  if (host.includes("xiaohongshu.com") || host.includes("xhslink.com")) {
    return {
      ok: true,
      platform: "小红书",
      mode: "public-html",
      caution: "小红书页面经常要求登录。只解析公开标签，不绕过登录。",
    };
  }
  return {
    ok: true,
    platform: "网页",
    mode: "public-html",
    caution: "只读取公开页面的标题和描述，不下载视频文件。",
  };
}

export function youtubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || null;
  const fromQuery = url.searchParams.get("v");
  if (fromQuery) return fromQuery;
  const match = url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/);
  return match?.[1] ?? null;
}

export function bilibiliId(value: string): string | null {
  const match = value.match(/BV[0-9A-Za-z]+/);
  return match?.[0] ?? null;
}

export function parseBaiduHot(html: string): string[] {
  const titles: string[] = [];
  const pattern = /"word":"((?:\\.|[^"\\]){2,40})"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const title = decodeHtml(match[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))).replace(/\\"/g, '"'));
    if (title && !titles.includes(title)) titles.push(title);
    if (titles.length >= 20) break;
  }
  return titles.length >= 5 ? titles : [];
}

export function parseZhihuHot(json: unknown): string[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  const titles: string[] = [];
  for (const item of data) {
    const title = (item as { target?: { title?: unknown } })?.target?.title;
    if (typeof title === "string" && title.trim()) titles.push(title.trim());
  }
  return titles;
}

export function parseTopicLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s\-*·\d.、]+/, "").trim())
    .filter(Boolean);
}

export function clipText(text: string, cap: number): { text: string; clipped: boolean } {
  const chars = Array.from(text);
  if (chars.length <= cap) return { text, clipped: false };
  return {
    text: `${chars.slice(0, cap).join("")}\n\n[后面省略了。完整内容还在应用里。]`,
    clipped: true,
  };
}
