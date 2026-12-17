import { useState } from "react";
import { EXCLUSIONS } from "../../shared/exclusions";
import { RECOMMENDED_SKILL_IDS } from "../../shared/skills";
import type { DeskApi } from "../../shared/desk";
import type { Snapshot } from "../../shared/types";
import { blobToBase64, toggleId } from "../files";

export function SkillsPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const groups = [
    ["张科的技能", snap.skills.filter((skill) => skill.origin === "builtin")],
    ["GitHub 上打包进来的技能", snap.skills.filter((skill) => skill.origin === "github")],
    ["导入的技能", snap.skills.filter((skill) => skill.origin === "imported")],
  ] as const;

  async function toggle(id: string) {
    await desk.saveSelection({ ...snap.selection, skillIds: toggleId(snap.selection.skillIds, id) });
    await reload();
  }

  async function onFile(file: File) {
    setError("");
    try {
      await desk.importSkill({ filename: file.name, dataBase64: await blobToBase64(file) });
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没有导入。");
    }
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>技能库</h1>
          <p>勾选后会记住，不用每次重传。GitHub 技能的正文已经打进应用，生成时不需要再下载。</p>
        </div>
        <div className="row">
          <label className="ghost" style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #d9c8b2" }}>
            导入 md / txt / docx
            <input hidden type="file" accept=".md,.txt,.markdown,.docx" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
              event.target.value = "";
            }} />
          </label>
          <button
            className="ghost"
            type="button"
            onClick={() => desk.saveSelection({
              ...snap.selection,
              skillIds: Array.from(new Set([...snap.selection.skillIds, ...RECOMMENDED_SKILL_IDS])),
            }).then(reload)}
          >
            勾选短视频常用组合
          </button>
        </div>
      </header>
      {error && <p className="banner bad">{error}</p>}
      {groups.map(([label, skills]) => (
        <div className="stack" key={label}>
          <h2>{label}</h2>
          {skills.length === 0 && <p className="muted">还没有。</p>}
          {skills.map((skill) => (
            <article className="card stack" key={skill.id}>
              <div className="row">
                <label className="checks">
                  <span className={snap.selection.skillIds.includes(skill.id) ? "on" : ""}>
                    <input type="checkbox" checked={snap.selection.skillIds.includes(skill.id)} onChange={() => toggle(skill.id)} />
                    生成时使用
                  </span>
                </label>
                <strong>{skill.name}</strong>
                {typeof skill.stars === "number" && <span className="badge">{skill.stars.toLocaleString("en-US")} stars · {skill.starsCheckedOn}</span>}
              </div>
              <p>{skill.why}</p>
              <p className="muted">{skill.license}</p>
              <div className="row">
                {skill.sourceUrl && <button className="ghost" type="button" onClick={() => desk.openExternal(skill.sourceUrl)}>打开来源</button>}
                <button className="ghost" type="button" onClick={() => desk.getSkillText(skill.id).then((value) => { setTitle(skill.name); setText(value); })}>查看正文</button>
                {skill.origin === "imported" && (
                  <button className="warn" type="button" onClick={() => desk.deleteSkill(skill.id).then(reload)}>删除</button>
                )}
              </div>
            </article>
          ))}
        </div>
      ))}
      {text && (
        <article className="card stack">
          <div className="row"><h2>{title}</h2><button className="ghost" type="button" onClick={() => setText("")}>收起</button></div>
          <div className="skill-view">{text}</div>
        </article>
      )}
      <div className="card stack">
        <h2>看过但没有打包的</h2>
        {EXCLUSIONS.map((item) => (
          <p key={item.url}>
            <button className="ghost" type="button" onClick={() => desk.openExternal(item.url)}>{item.name}</button>
            {item.stars != null && ` · ${item.stars.toLocaleString("en-US")} stars · ${item.starsCheckedOn}`}
            。{item.license} {item.whyNot}
          </p>
        ))}
      </div>
    </section>
  );
}
