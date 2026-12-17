import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import {
  bilibiliId,
  mp4DurationSeconds,
  pageNeedsLogin,
  parseHtmlMeta,
  parseSubtitle,
  planVideoUrl,
  structureNotes,
  youtubeId,
} from "../shared/parse";
import type { Reference } from "../shared/types";

const execFileAsync = promisify(execFile);
const VIDEO_EXT = new Set([".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"]);

function draft(partial: Partial<Reference> & Pick<Reference, "title" | "platform">): Reference {
  return {
    id: partial.id ?? crypto.randomUUID(),
    title: partial.title,
    platform: partial.platform,
    sourceUrl: partial.sourceUrl ?? "",
    filePath: partial.filePath ?? "",
    transcript: partial.transcript ?? "",
    notes: partial.notes ?? "",
    limitation: partial.limitation ?? "",
    builtin: false,
    createdAt: new Date().toISOString(),
  };
}

async function fetchPublic(url: string, signal: AbortSignal): Promise<{
  status: number;
  finalUrl: string;
  contentType: string;
  body: string;
  isMedia: boolean;
}> {
  const response = await fetch(url, {
    redirect: "follow",
    headers: {
      Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    },
    signal,
  });
  const contentType = response.headers.get("content-type") || "";
  if (/video|audio|octet-stream/i.test(contentType)) {
    await response.body?.cancel();
    return { status: response.status, finalUrl: response.url, contentType, body: "", isMedia: true };
  }
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    return { status: response.status, finalUrl: response.url, contentType, body: text.slice(0, 1_200_000), isMedia: false };
  }
  const decoder = new TextDecoder();
  let body = "";
  while (body.length < 1_200_000) {
    const { done, value } = await reader.read();
    if (done) break;
    body += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return { status: response.status, finalUrl: response.url, contentType, body: body.slice(0, 1_200_000), isMedia: false };
}

export async function analyzeUrl(raw: string): Promise<Reference> {
  const plan = planVideoUrl(raw);
  if (!plan.ok) throw new Error(plan.reason || "无法读取这个链接。");
  const signal = AbortSignal.timeout(12_000);
  let page: Awaited<ReturnType<typeof fetchPublic>>;
  try {
    page = await fetchPublic(raw.trim(), signal);
  } catch {
    return draft({
      title: "没有拿到公开页面",
      platform: plan.platform,
      sourceUrl: raw.trim(),
      limitation: `${plan.caution} 这次连公开页面也没有打开。请上传视频，或粘贴字幕、口播稿。`,
    });
  }
  if (page.isMedia) {
    return draft({
      title: "这是视频直链",
      platform: plan.platform,
      sourceUrl: page.finalUrl,
      limitation: "链接指向视频文件。应用不把整段视频下载下来。请把文件保存到电脑后，用「上传视频」。",
    });
  }
  const blocked = pageNeedsLogin(page.body, page.status);
  const meta = parseHtmlMeta(page.body);
  if (plan.mode === "youtube-public") {
    return analyzeYoutube(raw.trim(), plan.caution, page, blocked, meta);
  }
  if (plan.mode === "bilibili-public") {
    return analyzeBilibili(page.finalUrl || raw.trim(), plan.caution, blocked, meta);
  }
  const notes = [meta.siteName, meta.description].filter(Boolean).join("\n");
  return draft({
    title: meta.title || "公开页面没有标题",
    platform: plan.platform,
    sourceUrl: page.finalUrl || raw.trim(),
    notes,
    limitation: blocked ? `${plan.caution}\n${blocked}` : `${plan.caution} 没有拿到可核对的字幕。`,
  });
}

async function analyzeYoutube(
  raw: string,
  caution: string,
  page: Awaited<ReturnType<typeof fetchPublic>>,
  blocked: string | null,
  meta: { title: string; description: string; siteName: string },
): Promise<Reference> {
  let title = meta.title;
  let author = "";
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(raw)}`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (response.ok) {
      const json = (await response.json()) as { title?: string; author_name?: string };
      title = json.title || title;
      author = json.author_name || "";
    }
  } catch {
    /* oEmbed is optional */
  }
  const id = youtubeId(new URL(page.finalUrl || raw));
  let transcript = "";
  if (id) {
    for (const lang of ["zh-Hans", "zh-CN", "zh", "en"]) {
      try {
        const response = await fetch(`https://www.youtube.com/api/timedtext?v=${encodeURIComponent(id)}&lang=${lang}&fmt=vtt`, {
          signal: AbortSignal.timeout(12_000),
        });
        const text = response.ok ? await response.text() : "";
        if (text.includes("WEBVTT") || text.includes("<text")) {
          const cues = parseSubtitle("captions.vtt", text.includes("WEBVTT") ? text : "");
          transcript = cues.length ? cues.map((cue) => cue.text).join("\n") : "";
          if (!transcript && text.includes("<text")) {
            transcript = [...text.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => decodeURIComponent(match[1])).join("\n");
          }
          if (transcript.trim()) break;
        }
      } catch {
        /* try the next language */
      }
    }
  }
  const cues = transcript ? parseSubtitle("captions.srt", transcript.includes("-->") ? transcript : "") : [];
  const notes = [author && `作者：${author}`, meta.description, cues.length ? `字幕节拍：\n${structureNotes(cues)}` : ""]
    .filter(Boolean)
    .join("\n\n");
  return draft({
    title: title || "YouTube 视频",
    platform: "YouTube",
    sourceUrl: raw,
    transcript,
    notes,
    limitation: transcript
      ? `${caution} 字幕来自公开地址，没有下载视频。`
      : `${caution}${blocked ? `\n${blocked}` : ""}\n没有拿到公开字幕。可以把字幕文件或口播稿贴进来。`,
  });
}

async function analyzeBilibili(
  finalUrl: string,
  caution: string,
  blocked: string | null,
  meta: { title: string; description: string },
): Promise<Reference> {
  const bvid = bilibiliId(finalUrl);
  if (!bvid) {
    return draft({
      title: meta.title || "哔哩哔哩",
      platform: "哔哩哔哩",
      sourceUrl: finalUrl,
      notes: meta.description,
      limitation: `${caution}${blocked ? `\n${blocked}` : ""}`,
    });
  }
  try {
    const response = await fetch(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
      signal: AbortSignal.timeout(12_000),
    });
    const json = (await response.json()) as {
      code?: number;
      data?: { title?: string; desc?: string; duration?: number; owner?: { name?: string }; tname?: string };
    };
    if (json.code === 0 && json.data) {
      const minutes = json.data.duration ? `${Math.floor(json.data.duration / 60)} 分 ${json.data.duration % 60} 秒` : "";
      return draft({
        title: json.data.title || meta.title || bvid,
        platform: "哔哩哔哩",
        sourceUrl: finalUrl,
        notes: [`UP 主：${json.data.owner?.name || "未知"}`, json.data.tname, minutes && `时长：${minutes}`, json.data.desc]
          .filter(Boolean)
          .join("\n"),
        limitation: `${caution} 公开信息里通常没有完整字幕。`,
      });
    }
  } catch {
    /* fall through */
  }
  return draft({
    title: meta.title || bvid,
    platform: "哔哩哔哩",
    sourceUrl: finalUrl,
    notes: meta.description,
    limitation: `${caution}${blocked ? `\n${blocked}` : ""}\n公开信息接口没有返回正文。`,
  });
}

export async function analyzeVideoParts(input: {
  name: string;
  size: number;
  head: Buffer;
  tail: Buffer;
  filePath?: string;
}): Promise<Reference> {
  const duration = mp4DurationSeconds(input.head) ?? mp4DurationSeconds(input.tail);
  const notes: string[] = [`文件：${input.name}`, `大小：${(input.size / (1024 * 1024)).toFixed(1)} MB`];
  if (duration) notes.push(`时长：约 ${Math.round(duration)} 秒（从文件头读取，没有做画面识别）。`);
  else notes.push("没有从文件头读到时长。");
  let transcript = "";
  const filePath = usableVideoPath(input.filePath);
  if (filePath) {
    const probe = await probeFile(filePath);
    if (probe) notes.push(probe);
    const sidecar = readSidecar(filePath);
    if (sidecar) {
      transcript = sidecar;
      const cues = parseSubtitle(filePath + ".srt", sidecar);
      const beats = structureNotes(cues);
      if (beats) notes.push(`字幕节拍：\n${beats}`);
    }
  }
  notes.push("没有把画面送给模型。镜头只能依据字幕停顿，或你自己写下的口播稿。");
  return draft({
    title: path.basename(input.name, path.extname(input.name)),
    platform: "本地视频",
    filePath: filePath ?? "",
    transcript,
    notes: notes.join("\n"),
    limitation: filePath
      ? "本地文件只读取时长、可选的 ffprobe 信息和同名字幕，不上传视频。"
      : "这次只读了文件头。若要同名字幕或 ffprobe，请在桌面版里选择本机文件。",
  });
}

function usableVideoPath(filePath: string | undefined): string | null {
  if (!filePath) return null;
  const ext = path.extname(filePath).toLowerCase();
  if (!VIDEO_EXT.has(ext)) return null;
  try {
    if (!fs.statSync(filePath).isFile()) return null;
  } catch {
    return null;
  }
  return filePath;
}

function readSidecar(filePath: string): string {
  const base = filePath.slice(0, -path.extname(filePath).length);
  for (const ext of [".srt", ".vtt", ".ass", ".txt"]) {
    const candidate = base + ext;
    try {
      const text = fs.readFileSync(candidate, "utf8");
      if (text.trim()) return text.slice(0, 200_000);
    } catch {
      /* no sidecar */
    }
  }
  return "";
}

async function probeFile(filePath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
      { timeout: 8000 },
    );
    const json = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: { codec_type?: string; width?: number; height?: number }[];
    };
    const video = json.streams?.find((stream) => stream.codec_type === "video");
    const duration = json.format?.duration ? `${Math.round(Number(json.format.duration))} 秒` : "";
    const size = video?.width && video.height ? `${video.width}×${video.height}` : "";
    return ["ffprobe", duration, size].filter(Boolean).join(" · ");
  } catch {
    return "";
  }
}
