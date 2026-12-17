import type { Piece } from "./types";

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

export function parseModelJson(raw: string): { pieces: Piece[]; warnings: string[]; parsed: boolean } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced?.[1] ?? raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return { pieces: [], warnings: ["模型没有返回可解析的 JSON。下面保留原文。"], parsed: false };
  }
  try {
    const json = JSON.parse(body.slice(start, end + 1)) as {
      warnings?: unknown;
      pieces?: unknown;
    };
    const piecesRaw = Array.isArray(json.pieces) ? json.pieces : [];
    const pieces: Piece[] = piecesRaw.map((item) => {
      const record = (item ?? {}) as Record<string, unknown>;
      return {
        accountId: asString(record.accountId),
        title: asString(record.title),
        coverLine: asString(record.coverLine),
        hook: asString(record.hook),
        script: asString(record.script),
        caption: asString(record.caption),
        hashtags: asStringList(record.hashtags),
        pinnedComment: asString(record.pinnedComment),
        shotNotes: asString(record.shotNotes),
        sourcedFacts: asStringList(record.sourcedFacts),
        omittedBecauseUnverified: asStringList(record.omittedBecauseUnverified),
      };
    });
    return { pieces, warnings: asStringList(json.warnings), parsed: true };
  } catch {
    return { pieces: [], warnings: ["模型返回的 JSON 不完整。下面保留原文。"], parsed: false };
  }
}
