import { useState } from "react";
import { historyToMarkdown } from "../../shared/format";
import { styleById } from "../../shared/styles";
import type { DeskApi } from "../../shared/desk";
import type { HistoryItem, Snapshot } from "../../shared/types";
import { PieceList } from "./pieces";

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function HistoryPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<HistoryItem | null>(null);
  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>成稿</h1>
          <p>最近 40 次。记录里没有密钥。</p>
        </div>
      </header>
      {snap.history.length === 0 && <p className="muted">还没有成稿。</p>}
      {snap.history.map((item) => (
        <article className="card row" key={item.id}>
          <div>
            <strong>{item.title}</strong>
            <p className="muted">{formatWhen(item.createdAt)} · {styleById(item.styleId).name} · {item.profileName} / {item.model}</p>
          </div>
          <button className="ghost" type="button" onClick={() => setOpen(item)}>查看</button>
          <button className="ghost" type="button" onClick={() => desk.exportMarkdown(historyToMarkdown(item, snap.accounts), `${item.title || "成稿"}.md`)}>导出</button>
          <button className="warn" type="button" onClick={() => desk.deleteHistory(item.id).then(reload)}>删除</button>
        </article>
      ))}
      {open && (
        <div className="stack">
          <PieceList pieces={open.pieces} accounts={snap.accounts} />
          {open.warnings.length > 0 && <div className="card"><ul>{open.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
        </div>
      )}
    </section>
  );
}
