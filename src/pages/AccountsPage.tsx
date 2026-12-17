import { useState } from "react";
import { COUNTRY_OPTIONS, createEmptyAccount, defaultLanguageForCountry, LANGUAGE_OPTIONS, PLATFORM_OPTIONS } from "../../shared/accounts";
import type { DeskApi } from "../../shared/desk";
import type { Account, Snapshot } from "../../shared/types";

export function AccountsPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState<Account | null>(null);

  async function save(accounts: Account[]) {
    await desk.saveAccounts(accounts);
    await reload();
  }

  function update(next: Account) {
    setDraft(next);
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>我的账号</h1>
          <p>抖音、视频号、小红书、X、LinkedIn、Facebook、YouTube、Instagram 默认启用。TikTok 先关掉，需要时再打开。</p>
        </div>
        <button className="ghost" type="button" onClick={() => desk.restoreAccounts().then(reload)}>补回预置账号</button>
      </header>
      <div className="card">
        <table>
          <thead>
            <tr><th>平台</th><th>名称</th><th>市场</th><th>语言</th><th>状态</th><th></th></tr>
          </thead>
          <tbody>
            {snap.accounts.map((account) => (
              <tr key={account.id}>
                <td>{account.platform}{account.optional ? " · 可选" : ""}</td>
                <td>{account.name}{account.handle && account.handle !== account.name && account.handle !== `@${account.name}` ? ` ${account.handle}` : ""}</td>
                <td>{account.country}</td>
                <td>{LANGUAGE_OPTIONS.find((item) => item.id === account.language)?.label ?? account.language}</td>
                <td>{account.enabled ? "启用" : "关闭"}</td>
                <td className="row">
                  <button className="ghost" type="button" onClick={() => save(snap.accounts.map((item) => item.id === account.id ? { ...item, enabled: !item.enabled } : item))}>
                    {account.enabled ? "停用" : "启用"}
                  </button>
                  <button className="ghost" type="button" onClick={() => setDraft(account)}>编辑</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {draft && (
        <form
          className="card stack"
          onSubmit={(event) => {
            event.preventDefault();
            const next = draft.id
              ? snap.accounts.map((item) => (item.id === draft.id ? draft : item))
              : [...snap.accounts, { ...draft, id: crypto.randomUUID() }];
            void save(next).then(() => setDraft(null));
          }}
        >
          <h2>{draft.id ? "编辑账号" : "添加账号"}</h2>
          <div className="two">
            <label className="field">平台
              <select value={draft.platform} onChange={(event) => update({ ...draft, platform: event.target.value })}>
                {PLATFORM_OPTIONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="field">名称
              <input value={draft.name} onChange={(event) => update({ ...draft, name: event.target.value })} />
            </label>
            <label className="field">账号名
              <input value={draft.handle} onChange={(event) => update({ ...draft, handle: event.target.value })} />
            </label>
            <label className="field">国家或市场
              <select
                value={draft.country}
                onChange={(event) => {
                  const country = event.target.value;
                  update({ ...draft, country, language: defaultLanguageForCountry(country) });
                }}
              >
                {COUNTRY_OPTIONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="field">语言
              <select
                value={draft.language}
                disabled={draft.platform === "抖音" || draft.platform === "视频号" || draft.platform === "小红书"}
                onChange={(event) => update({ ...draft, language: event.target.value })}
              >
                {LANGUAGE_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
          {(draft.platform === "抖音" || draft.platform === "视频号" || draft.platform === "小红书") && (
            <p className="muted">中文平台固定用中文。</p>
          )}
          <label className="field">备注
            <textarea value={draft.notes} onChange={(event) => update({ ...draft, notes: event.target.value })} />
          </label>
          <div className="row">
            <button className="primary" type="submit">保存账号</button>
            <button className="warn" type="button" onClick={() => save(snap.accounts.filter((item) => item.id !== draft.id)).then(() => setDraft(null))}>删除</button>
            <button className="ghost" type="button" onClick={() => setDraft(null)}>取消</button>
          </div>
        </form>
      )}
      {!draft && (
        <button className="primary" type="button" onClick={() => setDraft(createEmptyAccount())}>添加账号</button>
      )}
    </section>
  );
}
