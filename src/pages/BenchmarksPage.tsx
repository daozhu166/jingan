import { useState } from "react";
import type { DeskApi } from "../../shared/desk";
import type { Benchmark, Snapshot } from "../../shared/types";

const EMPTY: Benchmark = { id: "", name: "", category: "", formula: "", moves: "", avoid: "", builtin: false };

export function BenchmarksPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState<Benchmark>(EMPTY);

  async function saveAll(benchmarks: Benchmark[]) {
    await desk.saveBenchmarks(benchmarks);
    await reload();
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>对标账号</h1>
          <p>预置了技能库里的 9 个账号。生成时勾选，只用他们的结构，不挪用他们的数字和金句。</p>
        </div>
        <button className="ghost" type="button" onClick={() => desk.restoreBenchmarks().then(reload)}>补回预置对标</button>
      </header>
      {snap.benchmarks.map((item) => (
        <article className="card stack" key={item.id}>
          <div className="row">
            <h2>{item.name}</h2>
            <span className="badge">{item.category}</span>
          </div>
          <p>{item.formula}</p>
          <p className="muted">{item.moves}</p>
          <p>不要：{item.avoid}</p>
          <div className="row">
            <button className="ghost" type="button" onClick={() => setDraft(item)}>编辑</button>
            <button className="warn" type="button" onClick={() => saveAll(snap.benchmarks.filter((entry) => entry.id !== item.id))}>删除</button>
          </div>
        </article>
      ))}
      <form
        className="card stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.name.trim()) return;
          const next = draft.id
            ? snap.benchmarks.map((item) => (item.id === draft.id ? draft : item))
            : [...snap.benchmarks, { ...draft, id: crypto.randomUUID(), builtin: false }];
          void saveAll(next).then(() => setDraft(EMPTY));
        }}
      >
        <h2>{draft.id ? "编辑对标" : "添加对标"}</h2>
        <div className="two">
          <label className="field">名称<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="field">类型<input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} /></label>
        </div>
        <label className="field">公式<textarea value={draft.formula} onChange={(event) => setDraft({ ...draft, formula: event.target.value })} /></label>
        <label className="field">做法<textarea value={draft.moves} onChange={(event) => setDraft({ ...draft, moves: event.target.value })} /></label>
        <label className="field">不要学什么<textarea value={draft.avoid} onChange={(event) => setDraft({ ...draft, avoid: event.target.value })} /></label>
        <div className="row">
          <button className="primary" type="submit">保存</button>
          {draft.id && <button className="ghost" type="button" onClick={() => setDraft(EMPTY)}>改为新建</button>}
        </div>
      </form>
    </section>
  );
}
