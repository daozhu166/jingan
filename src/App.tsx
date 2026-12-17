import { useEffect, useState } from "react";
import icon from "../build/icon.png";
import type { DeskApi } from "../shared/desk";
import type { Snapshot } from "../shared/types";
import { isBrowserRuntime, loadDesk } from "./desk";
import { AccountsPage } from "./pages/AccountsPage";
import { BenchmarksPage } from "./pages/BenchmarksPage";
import { HistoryPage } from "./pages/HistoryPage";
import { ReferencesPage } from "./pages/ReferencesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SkillsPage } from "./pages/SkillsPage";
import { TopicsPage } from "./pages/TopicsPage";
import { WritePage } from "./pages/WritePage";

const NAV = [
  ["write", "写文案"],
  ["references", "参考视频"],
  ["benchmarks", "对标账号"],
  ["skills", "技能库"],
  ["accounts", "我的账号"],
  ["topics", "热点"],
  ["history", "成稿"],
  ["settings", "设置"],
] as const;

type Page = (typeof NAV)[number][0];

export function App() {
  const [desk, setDesk] = useState<DeskApi | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [page, setPage] = useState<Page>("write");
  const [error, setError] = useState("");

  async function reload(api = desk) {
    if (!api) return;
    setSnap(await api.snapshot());
  }

  useEffect(() => {
    loadDesk()
      .then(async (api) => {
        setDesk(api);
        setSnap(await api.snapshot());
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "打不开应用。"));
  }, []);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src={icon} alt="" />
          <div>
            <strong>镜案</strong>
            <span>短视频文案工作台</span>
          </div>
        </div>
        <nav className="nav">
          {NAV.map(([id, label]) => (
            <button key={id} className={page === id ? "active" : ""} onClick={() => setPage(id)} type="button">
              {label}
            </button>
          ))}
        </nav>
        <p className="sidebar-note">
          {isBrowserRuntime()
            ? "网页原型的密钥只留在这台浏览器。演示模式不发送密钥。没有密钥也可以管理账号和技能。"
            : "模型密钥只留在这台电脑，不进安装包。没有密钥也可以管理账号和技能。"}
        </p>
      </aside>
      <main className="main">
        {error && <p className="banner bad">{error}</p>}
        {desk && snap && page === "write" && <WritePage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "references" && <ReferencesPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "benchmarks" && <BenchmarksPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "skills" && <SkillsPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "accounts" && <AccountsPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "topics" && <TopicsPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "history" && <HistoryPage desk={desk} snap={snap} reload={reload} />}
        {desk && snap && page === "settings" && <SettingsPage desk={desk} snap={snap} reload={reload} />}
      </main>
    </div>
  );
}
