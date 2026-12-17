import type { Account, Piece } from "../../shared/types";
import { languageLabel, outputLanguage } from "../../shared/accounts";

export function PieceList({ pieces, accounts }: { pieces: Piece[]; accounts: Account[] }) {
  if (!pieces.length) return <p className="muted">还没有成稿。</p>;
  return (
    <div className="stack">
      {pieces.map((piece, index) => {
        const account = accounts.find((item) => item.id === piece.accountId);
        const heading = account
          ? account.name && account.name !== account.platform
            ? `${account.platform} · ${account.name}`
            : account.platform
          : piece.accountId || `第 ${index + 1} 条`;
        const language = account ? languageLabel(outputLanguage(account).code) : "";
        return (
          <article className="card piece" key={`${piece.accountId}-${index}`}>
            <div className="row">
              <h3>{heading}</h3>
              {language && <span className="badge">{language}</span>}
            </div>
            {piece.title && <p>标题：{piece.title}</p>}
            {piece.coverLine && <p>封面：{piece.coverLine}</p>}
            {piece.hook && <p>钩子：{piece.hook}</p>}
            {piece.script && <div className="script">{piece.script}</div>}
            {piece.caption && <p>发布文案：{piece.caption}</p>}
            {piece.hashtags.length > 0 && <p>标签：{piece.hashtags.join(" ")}</p>}
            {piece.pinnedComment && <p>置顶评论：{piece.pinnedComment}</p>}
            {piece.shotNotes && <p>画面：{piece.shotNotes}</p>}
            {piece.sourcedFacts.length > 0 && (
              <div>
                <strong>依据</strong>
                <ul>{piece.sourcedFacts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
              </div>
            )}
            {piece.omittedBecauseUnverified.length > 0 && (
              <div>
                <strong>没有写入</strong>
                <ul>{piece.omittedBecauseUnverified.map((fact) => <li key={fact}>{fact}</li>)}</ul>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
