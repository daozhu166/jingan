import { languageLabel, outputLanguage } from "./accounts";
import { styleById } from "./styles";
import type { Account, HistoryItem, Piece } from "./types";

export function pieceToMarkdown(piece: Piece, account?: Account): string {
  const heading = account ? `${account.platform} · ${account.name}` : piece.accountId;
  const language = account ? languageLabel(outputLanguage(account).code) : "";
  const lines = [
    `## ${heading}`,
    language ? `语言：${language}` : "",
    piece.title ? `标题：${piece.title}` : "",
    piece.coverLine ? `封面：${piece.coverLine}` : "",
    piece.hook ? `钩子：${piece.hook}` : "",
    "",
    piece.script,
    "",
    piece.caption ? `发布文案：\n${piece.caption}` : "",
    piece.hashtags.length ? `标签：${piece.hashtags.join(" ")}` : "",
    piece.pinnedComment ? `置顶评论：${piece.pinnedComment}` : "",
    piece.shotNotes ? `画面：\n${piece.shotNotes}` : "",
    piece.sourcedFacts.length ? `依据：\n${piece.sourcedFacts.map((item) => `- ${item}`).join("\n")}` : "",
    piece.omittedBecauseUnverified.length
      ? `没有写入的内容：\n${piece.omittedBecauseUnverified.map((item) => `- ${item}`).join("\n")}`
      : "",
  ];
  return lines.filter((line) => line !== "").join("\n");
}

export function historyToMarkdown(item: HistoryItem, accounts: Account[]): string {
  const style = styleById(item.styleId).name;
  const body = item.pieces
    .map((piece) => pieceToMarkdown(piece, accounts.find((account) => account.id === piece.accountId)))
    .join("\n\n");
  const warnings = item.warnings.length ? item.warnings.map((warning) => `- ${warning}`).join("\n") : "无";
  return `# ${item.title || "未命名成稿"}\n\n风格：${style}\n模型：${item.profileName} / ${item.model}\n时间：${item.createdAt}\n\n## 提醒\n${warnings}\n\n${body}\n`;
}
