import { useState } from "react";
import { PRESET_ACCOUNTS } from "../../shared/accounts";
import type { DeskApi } from "../../shared/desk";
import { isBrowserRuntime } from "../desk";
import { presetById, PROVIDER_PRESETS, providerLabel, validateEndpoint } from "../../shared/providers";
import type { PublicProfile, Snapshot } from "../../shared/types";

type FormState = {
  id: string;
  name: string;
  provider: string;
  endpoint: string;
  model: string;
  apiKey: string;
  clearKey: boolean;
};

const EMPTY: FormState = {
  id: "",
  name: "",
  provider: "deepseek",
  endpoint: presetById("deepseek").endpoint,
  model: presetById("deepseek").model,
  apiKey: "",
  clearKey: false,
};

export function SettingsPage({ desk, snap, reload }: { desk: DeskApi; snap: Snapshot; reload: () => Promise<void> }) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const editing = snap.profiles.find((profile) => profile.id === form.id);

  function edit(profile: PublicProfile) {
    setForm({
      id: profile.id,
      name: profile.name,
      provider: profile.provider,
      endpoint: profile.endpoint,
      model: profile.model,
      apiKey: "",
      clearKey: false,
    });
    setMessage("");
    setError("");
  }

  function onProvider(provider: string) {
    const preset = presetById(provider);
    setForm((current) => ({
      ...current,
      provider,
      endpoint: provider === "custom" ? current.endpoint : preset.endpoint,
      model: provider === "custom" ? current.model : preset.model,
    }));
  }

  async function save() {
    setError("");
    setMessage("");
    const endpointError = validateEndpoint(form.endpoint);
    if (!form.name.trim()) return setError("请填写显示名称。");
    if (endpointError) return setError(endpointError);
    if (!form.model.trim()) return setError("请填写模型名。");
    try {
      const saved = await desk.upsertProfile({
        id: form.id || undefined,
        name: form.name,
        provider: form.provider,
        endpoint: form.endpoint,
        model: form.model,
        apiKey: form.apiKey,
        clearKey: form.clearKey,
      });
      setForm({ ...form, id: saved.id, apiKey: "", clearKey: false });
      setMessage("已保存。界面只保留密钥末四位，完整密钥不再显示。");
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "没有保存。");
    }
  }

  async function test() {
    setError("");
    setMessage("");
    const result = await desk.testProfile({
      id: form.id || undefined,
      endpoint: form.endpoint,
      model: form.model,
      apiKey: form.apiKey,
    });
    if (result.ok) setMessage(result.message);
    else setError(result.message);
  }

  async function remove(profile: PublicProfile) {
    if (!window.confirm(`删除「${profile.name}」？密钥会从这台电脑上移除。`)) return;
    await desk.deleteProfile(profile.id);
    if (form.id === profile.id) setForm(EMPTY);
    await reload();
  }

  return (
    <section className="stack">
      <header className="page-head">
        <div>
          <h1>设置</h1>
          <p>可以保存多个模型。每个都有显示名称、服务商或接口、密钥和模型名。生成时再切换。</p>
        </div>
      </header>
      <p className="banner">
        {isBrowserRuntime()
          ? "可以保存多个模型。密钥只写在这台浏览器的 localStorage，保存后只显示末四位，不会写进网页文件。只有点「生成」或「测试连接」时，密钥才会发给所选接口。这里没有预置任何真实密钥。"
          : "密钥只写在这台电脑的用户目录里，不会放进安装包，也不会在保存后完整显示。这里没有预置任何真实密钥。"}
      </p>
      <div className="split">
        <div className="stack">
          <div className="card model-list">
            {snap.profiles.length === 0 && <p className="muted">还没有模型。右边可以添加第一个，之后还能继续加。</p>}
            {snap.profiles.map((profile) => (
              <article key={profile.id} className={profile.id === snap.activeProfileId ? "model-card active" : "model-card"}>
                <div className="row">
                  <strong>{profile.name}</strong>
                  {profile.id === snap.activeProfileId && <span className="badge">当前使用</span>}
                </div>
                <p>{providerLabel(profile.provider)} · {profile.model}</p>
                <p className="muted">{profile.endpoint}</p>
                <p className="keyhint">{profile.hasKey ? profile.keyHint : "未填写密钥"}</p>
                <div className="row">
                  <button className="ghost" type="button" onClick={() => desk.setActiveProfile(profile.id).then(reload)}>生成时用这个</button>
                  <button className="ghost" type="button" onClick={() => edit(profile)}>编辑</button>
                  <button className="warn" type="button" onClick={() => remove(profile)}>删除</button>
                </div>
              </article>
            ))}
          </div>
          <div className="card stack">
            <label className="field">
              生成温度 {snap.temperature.toFixed(1)}
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.1}
                value={snap.temperature}
                onChange={(event) => desk.setTemperature(Number(event.target.value)).then(reload)}
              />
            </label>
            <p className="muted">温度只影响说法，不放松「没有依据就不写数字」。</p>
            <p>数据目录：{snap.dataDir}</p>
            <p className="muted">settings.json 里有密钥。打开文件夹可以备份，不要把这个文件发给别人。卸载程序不会删除它。</p>
            <button className="ghost" type="button" onClick={() => desk.revealDataDir()}>打开数据文件夹</button>
            <p className="muted">版本 {snap.version}。预置账号 {PRESET_ACCOUNTS.length} 个，其中 TikTok 默认关闭。</p>
          </div>
        </div>
        <form
          className="card stack"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <h2>{form.id ? "编辑模型" : "添加模型"}</h2>
          <label className="field">
            显示名称
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="例如：日常用 DeepSeek" />
          </label>
          <label className="field">
            服务商
            <select value={form.provider} onChange={(event) => onProvider(event.target.value)}>
              {PROVIDER_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            接口地址
            <input value={form.endpoint} onChange={(event) => setForm({ ...form, endpoint: event.target.value })} placeholder="https://api.example.com/v1" />
          </label>
          <label className="field">
            模型名
            <input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} placeholder="deepseek-chat" />
          </label>
          <label className="field">
            API 密钥
            <input
              type="password"
              autoComplete="off"
              value={form.apiKey}
              placeholder={editing?.hasKey ? "已保存，留空则不更换" : "粘贴 API 密钥"}
              onChange={(event) => setForm({ ...form, apiKey: event.target.value, clearKey: false })}
            />
          </label>
          {editing?.hasKey && (
            <label className="checks">
              <span>
                <input
                  type="checkbox"
                  checked={form.clearKey}
                  onChange={(event) => setForm({ ...form, clearKey: event.target.checked, apiKey: "" })}
                />
                清除已保存的密钥
              </span>
            </label>
          )}
          <p className="muted">保存之后，这里不会回填完整密钥。线上接口使用 OpenAI 兼容的 chat/completions。</p>
          {message && <p className="banner ok">{message}</p>}
          {error && <p className="banner bad">{error}</p>}
          <div className="row">
            <button className="primary" type="submit">保存</button>
            <button className="ghost" type="button" onClick={test}>测试连接</button>
            <button className="ghost" type="button" onClick={() => setForm(EMPTY)}>新建另一个</button>
          </div>
        </form>
      </div>
    </section>
  );
}
