import { useState } from "react";
import type { DeskApi } from "../../shared/desk";
import type { Snapshot } from "../../shared/types";

export function TopicsPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [text, setText] = useState(snap.topics.text);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setBusy(true);
    try {
      await desk.refreshTopics();
      await reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>热点</h1>
          <p>公开热榜能打开就显示，打不开就留空。这里不会编一份热榜。</p>
        </div>
        <button className="primary" type="button" disabled={busy} onClick={refresh}>{busy ? "正在刷新…" : "尝试刷新公开热榜"}</button>
      </header>
      {snap.topics.sourceNote && <p className="banner ok">{snap.topics.sourceNote}{snap.topics.fetchedAt ? ` ${snap.topics.fetchedAt}` : ""}</p>}
      {snap.topics.lastError && <p className="banner">{snap.topics.lastError}</p>}
      {snap.topics.fetched.length > 0 && (
        <div className="card stack">
          <strong>刚拿到的公开标题</strong>
          {snap.topics.fetched.map((item) => (
            <label key={`${item.source}-${item.title}`} className="checks">
              <span>
                <input
                  type="checkbox"
                  checked={picked.includes(item.title)}
                  onChange={() => setPicked((current) => current.includes(item.title) ? current.filter((title) => title !== item.title) : [...current, item.title])}
                />
                {item.title} · {item.source}
              </span>
            </label>
          ))}
          <button
            className="ghost"
            type="button"
            onClick={() => setText((current) => [...current.split("\n").filter(Boolean), ...picked].join("\n"))}
          >
            把勾选的写进我的热点
          </button>
        </div>
      )}
      <label className="field">
        我的热点
        <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="一行一条。写的时候可以勾选「带上我保存的热点」。" />
      </label>
      <button className="primary" type="button" onClick={() => desk.saveTopics(text).then(reload)}>保存热点</button>
    </section>
  );
}
