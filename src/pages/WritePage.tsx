import { useMemo, useState } from "react";
import { isBrowserRuntime } from "../desk";
import { isLocalEndpoint, profileReady, providerLabel } from "../../shared/providers";
import { styleById, STYLES } from "../../shared/styles";
import type { DeskApi } from "../../shared/desk";
import type { GenerateResult, Snapshot } from "../../shared/types";
import { historyToMarkdown } from "../../shared/format";
import { toggleId } from "../files";
import { PieceList } from "./pieces";

export function WritePage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [material, setMaterial] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<GenerateResult | null>(null);
  const selection = snap.selection;
  const active = snap.profiles.find((item) => item.id === snap.activeProfileId) ?? snap.profiles[0] ?? null;
  const needsKey = !active || (!active.hasKey && !isLocalEndpoint(active.endpoint));
  const readyMessage = !active
    ? "还没有模型。可以先管理技能和账号。生成前，到设置里添加一个模型。"
    : profileReady({ endpoint: active.endpoint, model: active.model, apiKey: active.hasKey ? "saved-on-this-pc" : "" });
  const style = styleById(selection.styleId);
  const browser = isBrowserRuntime();

  const selectedAccounts = useMemo(
    () => snap.accounts.filter((account) => selection.accountIds.includes(account.id)),
    [snap.accounts, selection.accountIds],
  );

  async function patch(partial: Partial<typeof selection>) {
    await desk.saveSelection({ ...selection, ...partial });
    await reload();
  }

  async function onGenerate(demo = false) {
    if (!demo && !active) {
      setError("生成需要模型。请到设置里添加至少一个，可以保存多个服务商，写的时候再切换。也可以先用「演示模式」。");
      return;
    }
    setBusy(true);
    setError("");
    setStatus(demo ? "正在用演示模式写…" : "开始写…");
    const stop = desk.onProgress((payload) => setStatus(payload.message));
    try {
      const next = await desk.generate({
        profileId: active?.id ?? "",
        styleId: selection.styleId,
        accountIds: selection.accountIds,
        benchmarkIds: selection.benchmarkIds,
        skillIds: selection.skillIds,
        referenceId: selection.referenceId,
        title,
        material,
        useTopics: selection.useTopics,
        demo,
      });
      setResult(next);
      setStatus("写完了。");
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "生成失败。");
    } finally {
      stop();
      setBusy(false);
    }
  }

  async function copyAll() {
    if (!result) return;
    const markdown = historyToMarkdown(
      {
        id: "draft",
        createdAt: new Date().toISOString(),
        styleId: selection.styleId,
        profileName: result.profileName,
        model: result.model,
        title,
        warnings: result.warnings,
        pieces: result.pieces,
      },
      snap.accounts,
    );
    await navigator.clipboard.writeText(markdown);
    setStatus("已复制成稿。");
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>写文案</h1>
          <p>按账号和平台出稿。中文平台用中文，海外账号按它自己的语言写。</p>
        </div>
      </header>
      {browser && (
        <p className="banner ok">
          网页原型。密钥只存在这台浏览器的 localStorage，保存后只显示末四位，不会写进网页文件。点「生成」时才会发给所选接口。「演示模式」不发送密钥，用来看风格和语言。
        </p>
      )}
      {needsKey && (
        <p className="banner">
          {browser
            ? "现在就可以点「演示模式」。要让所选模型来写，先到「设置」里保存密钥。"
            : "生成需要你自己的模型密钥。可以保存多个服务商，写的时候再切换。管理和导入不需要密钥。到「设置」里添加。也可以先用「演示模式」。"}
        </p>
      )}
      <div className="workspace">
        <div className="stack">
          <div className="card stack">
            <label className="field">
              这次用的模型
              <select
                value={active?.id ?? ""}
                onChange={(event) => desk.setActiveProfile(event.target.value).then(reload)}
              >
                {snap.profiles.length === 0 && <option value="">还没有模型</option>}
                {snap.profiles.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.model} · {item.hasKey ? item.keyHint : "无密钥"}
                  </option>
                ))}
              </select>
            </label>
            {active && (
              <p className="muted">
                {providerLabel(active.provider)} · {active.endpoint}
                {active.hasKey ? ` · 密钥 ${active.keyHint}` : " · 未填写密钥"}
              </p>
            )}
            <label className="field">
              风格
              <select value={selection.styleId} onChange={(event) => patch({ styleId: event.target.value })}>
                {STYLES.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <p className="muted">{style.blurb}</p>
            {selection.styleId === "drama" && (
              <p className="banner">这个风格会写成对白场面：来回拆台、金句和反转，不会写成讲解口播。</p>
            )}
          </div>
          <div className="card stack">
            <strong>发给哪些账号</strong>
            <div className="checks">
              {snap.accounts.map((account) => (
                <label key={account.id} className={selection.accountIds.includes(account.id) ? "on" : ""}>
                  <input
                    type="checkbox"
                    checked={selection.accountIds.includes(account.id)}
                    disabled={!account.enabled}
                    onChange={() => patch({ accountIds: toggleId(selection.accountIds, account.id) })}
                  />
                  {account.platform}{account.name && account.name !== account.platform ? ` ${account.name}` : ""}
                  {!account.enabled && "（未启用）"}
                </label>
              ))}
            </div>
            <button className="ghost" type="button" onClick={() => patch({ accountIds: snap.accounts.filter((account) => account.enabled).map((account) => account.id) })}>
              全选已启用
            </button>
          </div>
          <div className="card stack">
            <strong>对标口气</strong>
            <div className="checks">
              {snap.benchmarks.map((item) => (
                <label key={item.id} className={selection.benchmarkIds.includes(item.id) ? "on" : ""}>
                  <input
                    type="checkbox"
                    checked={selection.benchmarkIds.includes(item.id)}
                    onChange={() => patch({ benchmarkIds: toggleId(selection.benchmarkIds, item.id) })}
                  />
                  {item.name}
                </label>
              ))}
            </div>
            <strong>这次用的技能</strong>
            <p className="muted">已选 {selection.skillIds.length} 个。建议一次 3 到 6 个，太多会挤掉材料。</p>
            <div className="checks">
              {snap.skills.map((skill) => (
                <label key={skill.id} className={selection.skillIds.includes(skill.id) ? "on" : ""}>
                  <input
                    type="checkbox"
                    checked={selection.skillIds.includes(skill.id)}
                    onChange={() => patch({ skillIds: toggleId(selection.skillIds, skill.id) })}
                  />
                  {skill.name}
                </label>
              ))}
            </div>
          </div>
          <div className="card stack">
            <label className="field">
              参考视频
              <select value={selection.referenceId} onChange={(event) => patch({ referenceId: event.target.value })}>
                <option value="">不使用</option>
                {snap.references.map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
              </select>
            </label>
            <label className="field">
              标题
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="可空" />
            </label>
            <label className="field">
              材料
              <textarea
                value={material}
                onChange={(event) => setMaterial(event.target.value)}
                placeholder="事实、观点、知识点。数字请带来源。没有的数字不要指望这里补上。"
              />
            </label>
            <label className="checks">
              <span className={selection.useTopics ? "on" : ""}>
                <input
                  type="checkbox"
                  checked={selection.useTopics}
                  onChange={(event) => patch({ useTopics: event.target.checked })}
                />
                带上我保存的热点
              </span>
            </label>
            <div className="row">
              <button className="primary" type="button" disabled={busy || needsKey} onClick={() => onGenerate(false)}>
                {busy ? "正在写…" : "生成"}
              </button>
              <button className="ghost" type="button" disabled={busy} onClick={() => onGenerate(true)}>
                演示模式
              </button>
              {busy && (
                <button className="ghost" type="button" onClick={() => desk.cancelGenerate()}>停止</button>
              )}
            </div>
            {needsKey && <p className="muted">{readyMessage}</p>}
          </div>
        </div>
        <div className="stack">
          {status && <p className="banner" role="status">{status}</p>}
          {error && <p className="banner bad">{error}</p>}
          {result && result.warnings.length > 0 && (
            <div className="card">
              <strong>提醒</strong>
              <ul>{result.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
            </div>
          )}
          {result && (
            <div className="row">
              <button className="ghost" type="button" onClick={copyAll}>复制全部</button>
              <button
                className="ghost"
                type="button"
                onClick={() => desk.exportMarkdown(historyToMarkdown({
                  id: "draft",
                  createdAt: new Date().toISOString(),
                  styleId: selection.styleId,
                  profileName: result.profileName,
                  model: result.model,
                  title,
                  warnings: result.warnings,
                  pieces: result.pieces,
                }, snap.accounts), "成稿.md")}
              >
                导出 Markdown
              </button>
            </div>
          )}
          {result && !result.parsed && result.raw && (
            <article className="card">
              <strong>模型原文</strong>
              <pre>{result.raw}</pre>
            </article>
          )}
          <PieceList pieces={result?.pieces ?? []} accounts={snap.accounts} />
          {selectedAccounts.length > 0 && !result && <p className="muted">结果会按账号分开出现。</p>}
        </div>
      </div>
    </section>
  );
}
