import { useState } from "react";
import type { DeskApi } from "../../shared/desk";
import type { Reference, Snapshot } from "../../shared/types";
import { blobToBase64 } from "../files";

const EMPTY: Reference = {
  id: "",
  title: "",
  platform: "",
  sourceUrl: "",
  filePath: "",
  transcript: "",
  notes: "",
  limitation: "",
  builtin: false,
  createdAt: "",
};

export function ReferencesPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [url, setUrl] = useState("https://weixin.qq.com/sph/AZ2P2wcwEX");
  const [draft, setDraft] = useState<Reference>(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function analyze() {
    setBusy(true);
    setError("");
    try {
      setDraft(await desk.analyzeUrl(url));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没有解析成功。");
    } finally {
      setBusy(false);
    }
  }

  async function onVideo(file: File) {
    setBusy(true);
    setError("");
    try {
      const headBlob = file.slice(0, 2_000_000);
      const tailStart = Math.max(0, file.size - 2_000_000);
      const tailBlob = file.slice(tailStart);
      setDraft(await desk.analyzeVideo({
        name: file.name,
        size: file.size,
        headBase64: await blobToBase64(headBlob),
        tailBase64: await blobToBase64(tailBlob),
        filePath: window.jinganPath?.forFile(file) || "",
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没有读到这个视频。");
    } finally {
      setBusy(false);
    }
  }

  async function onSubtitle(file: File) {
    const text = await file.text();
    setDraft({ ...draft, transcript: text, title: draft.title || file.name });
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>参考视频</h1>
          <p>可以贴链接，或上传视频、字幕、口播稿。平台如果只给二维码，就用文件或粘贴稿。</p>
        </div>
      </header>
      <div className="card stack">
        <label className="field">
          视频链接
          <input value={url} onChange={(event) => setUrl(event.target.value)} />
        </label>
        <div className="row">
          <button className="primary" type="button" disabled={busy} onClick={analyze}>解析公开信息</button>
          <label className="ghost" style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #d9c8b2" }}>
            上传视频
            <input hidden type="file" accept="video/*,.mp4,.mov,.mkv,.webm" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onVideo(file);
              event.target.value = "";
            }} />
          </label>
          <label className="ghost" style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #d9c8b2" }}>
            上传字幕
            <input hidden type="file" accept=".srt,.vtt,.ass,.txt,.md,.markdown" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onSubtitle(file);
              event.target.value = "";
            }} />
          </label>
        </div>
        {error && <p className="banner bad">{error}</p>}
        <label className="field">标题<input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label className="field">平台<input value={draft.platform} onChange={(event) => setDraft({ ...draft, platform: event.target.value })} /></label>
        <label className="field">结构或备注<textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
        <label className="field">字幕或口播稿<textarea value={draft.transcript} onChange={(event) => setDraft({ ...draft, transcript: event.target.value })} /></label>
        {draft.limitation && <p className="banner">{draft.limitation}</p>}
        <button
          className="primary"
          type="button"
          onClick={() => desk.saveReference({ ...draft, title: draft.title || "未命名参考" }).then(reload)}
        >
          保存为参考
        </button>
      </div>
      {snap.references.map((item) => (
        <article className="card stack" key={item.id}>
          <div className="row">
            <h2>{item.title}</h2>
            <span className="badge">{item.platform}</span>
            {item.builtin && <span className="badge">预置</span>}
          </div>
          {item.limitation && <p>{item.limitation}</p>}
          <p className="muted">{item.notes.slice(0, 280)}</p>
          {!item.builtin && (
            <button className="warn" type="button" onClick={() => desk.deleteReference(item.id).then(reload)}>删除</button>
          )}
        </article>
      ))}
    </section>
  );
}
