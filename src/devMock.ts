import mammoth from "mammoth";
import { DEFAULT_ACCOUNT_IDS, groupAccountsByLanguage, languageLabel, outputLanguage, PRESET_ACCOUNTS } from "../shared/accounts";
import { PRESET_BENCHMARKS } from "../shared/benchmarks";
import { buildDemoResult } from "../shared/demoCopy";
import type { DeskApi } from "../shared/desk";
import { parseModelJson } from "../shared/jsonOutput";
import { buildGenerationMessages } from "../shared/prompt";
import { chatCompletionsUrl, maskSecret, profileReady, redactSecrets, validateEndpoint } from "../shared/providers";
import { planVideoUrl } from "../shared/parse";
import type { Piece } from "../shared/types";
import type {
  Account,
  Benchmark,
  GenerateInput,
  HistoryItem,
  ProfileInput,
  PublicProfile,
  Reference,
  Selection,
  SkillMeta,
  Snapshot,
  StoredProfile,
  TopicState,
} from "../shared/types";
import catalog from "../resources/skills/catalog.json";

const rawFiles = import.meta.glob("../resources/skills/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

type CatalogSkill = SkillMeta & { file: string };
type Imported = { id: string; name: string; filename: string; text: string };

type DevState = {
  accounts: Account[];
  benchmarks: Benchmark[];
  profiles: StoredProfile[];
  activeProfileId: string | null;
  temperature: number;
  selection: Selection;
  topics: TopicState;
  references: Reference[];
  history: HistoryItem[];
  imported: Imported[];
};

const KEY = "jingan-preview";

function blank(): DevState {
  return {
    accounts: PRESET_ACCOUNTS.map((account) => ({ ...account })),
    benchmarks: PRESET_BENCHMARKS.map((item) => ({ ...item })),
    profiles: [],
    activeProfileId: null,
    temperature: 0.7,
    selection: {
      skillIds: [],
      styleId: "data-voice",
      accountIds: DEFAULT_ACCOUNT_IDS,
      benchmarkIds: [],
      referenceId: "",
      useTopics: true,
    },
    topics: { text: "", fetched: [], fetchedAt: null, lastError: null, sourceNote: null },
    references: [],
    history: [],
    imported: [],
  };
}

function load(): DevState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "") as DevState;
    return { ...blank(), ...parsed };
  } catch {
    return blank();
  }
}

function save(state: DevState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function publish(profile: StoredProfile): PublicProfile {
  const apiKey = profile.apiKey.trim();
  return {
    id: profile.id,
    name: profile.name,
    provider: profile.provider,
    endpoint: profile.endpoint,
    model: profile.model,
    hasKey: apiKey.length > 0,
    keyHint: maskSecret(apiKey),
  };
}

function bundled(): SkillMeta[] {
  return (catalog.skills as CatalogSkill[]).map((skill) => ({
    id: skill.id,
    name: skill.name,
    origin: skill.origin,
    sourceUrl: skill.sourceUrl,
    license: skill.license,
    stars: skill.stars,
    starsCheckedOn: skill.starsCheckedOn,
    why: skill.why,
    filename: skill.file.split("/").pop() || skill.file,
  }));
}

function skillText(state: DevState, id: string): string {
  const imported = state.imported.find((item) => item.id === id);
  if (imported) return imported.text;
  const skill = (catalog.skills as CatalogSkill[]).find((item) => item.id === id);
  if (!skill) throw new Error("没有找到这个技能。");
  const entry = Object.entries(rawFiles).find(([file]) => file.endsWith(skill.file));
  if (!entry) throw new Error("没有找到技能正文。");
  return entry[1];
}

function builtinReference(): Reference {
  return {
    id: "builtin-ref-huabingshi",
    title: "新三百六十行——职业画饼师",
    platform: "视频号",
    sourceUrl: "https://weixin.qq.com/sph/AZ2P2wcwEX",
    filePath: "",
    transcript: skillText(load(), "builtin-huabingshi"),
    notes: "这是预置分析。浏览器预览不会去下载视频。",
    limitation: "视频号分享页通常只有二维码。应用不登录、不下载视频。",
    builtin: true,
    createdAt: "2026-12-15T00:00:00.000Z",
  };
}

function snapshot(state: DevState): Snapshot {
  const imported: SkillMeta[] = state.imported.map((item) => ({
    id: item.id,
    name: item.name,
    origin: "imported",
    sourceUrl: "",
    license: "用户导入，只存在这台电脑",
    stars: null,
    starsCheckedOn: null,
    why: `从 ${item.filename} 导入。`,
    filename: item.filename,
  }));
  return {
    accounts: state.accounts,
    benchmarks: state.benchmarks,
    skills: [...bundled(), ...imported],
    references: [builtinReference(), ...state.references],
    topics: state.topics,
    profiles: state.profiles.map(publish),
    activeProfileId: state.activeProfileId,
    temperature: state.temperature,
    selection: state.selection,
    history: state.history,
    dataDir: "这台浏览器的 localStorage（键名 jingan-preview）。密钥不会写进网页文件。只有点「生成」时才会发给所选接口。",
    version: "web",
  };
}

let progress: ((payload: { message: string }) => void) | null = null;
let activeJob: AbortController | null = null;

function remember(state: DevState, input: GenerateInput, result: { warnings: string[]; pieces: Piece[]; profileName: string; model: string }) {
  state.selection = {
    skillIds: input.skillIds,
    styleId: input.styleId,
    accountIds: input.accountIds,
    benchmarkIds: input.benchmarkIds,
    referenceId: input.referenceId,
    useTopics: input.useTopics,
  };
  state.history = [
    {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      styleId: input.styleId,
      profileName: result.profileName,
      model: result.model,
      title: input.title.trim() || "未命名",
      warnings: result.warnings,
      pieces: result.pieces,
    },
    ...state.history,
  ].slice(0, 40);
  save(state);
}

async function callModel(options: {
  endpoint: string;
  apiKey: string;
  model: string;
  temperature: number;
  messages: { role: "system" | "user"; content: string }[];
  signal: AbortSignal;
}): Promise<string> {
  let response: Response;
  try {
    response = await fetch(chatCompletionsUrl(options.endpoint), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        temperature: options.temperature,
        messages: options.messages,
      }),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal.aborted) throw new Error("已停止。");
    const detail = redactSecrets(error instanceof Error ? error.message : "", [options.apiKey]);
    throw new Error(
      `浏览器没有连上这个接口。${detail ? `${detail}。` : ""}常见原因是服务商不允许网页跨域访问。密钥仍只留在这台浏览器的 localStorage，没有写进网页文件。可以改用「演示模式」，或改用 Windows 桌面版。`,
    );
  }
  const raw = await response.text();
  const body = redactSecrets(raw, [options.apiKey]);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("密钥被拒绝，或这个接口没有权限。密钥不会显示在这里。");
    if (response.status === 404) throw new Error("接口地址可能不对。OpenAI 兼容接口一般以 /v1 结尾。");
    if (response.status === 429) throw new Error("服务商限流了，等一会儿再试。");
    throw new Error(`模型接口返回 ${response.status}。${body.slice(0, 280)}`.trim());
  }
  let text = body;
  try {
    const json = JSON.parse(body) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
    if (json.error?.message) throw new Error(redactSecrets(json.error.message, [options.apiKey]));
    text = json.choices?.[0]?.message?.content || body;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  if (!text.trim()) throw new Error("模型没有返回文字。");
  return text;
}

export const browserDesk: DeskApi = {
  snapshot: async () => snapshot(load()),
  saveAccounts: async (accounts) => {
    const state = load();
    state.accounts = accounts;
    save(state);
  },
  restoreAccounts: async () => {
    const state = load();
    const ids = new Set(state.accounts.map((account) => account.id));
    for (const preset of PRESET_ACCOUNTS) if (!ids.has(preset.id)) state.accounts.push({ ...preset });
    save(state);
  },
  saveBenchmarks: async (benchmarks) => {
    const state = load();
    state.benchmarks = benchmarks;
    save(state);
  },
  restoreBenchmarks: async () => {
    const state = load();
    const ids = new Set(state.benchmarks.map((item) => item.id));
    for (const preset of PRESET_BENCHMARKS) if (!ids.has(preset.id)) state.benchmarks.push({ ...preset });
    save(state);
  },
  saveSelection: async (selection) => {
    const state = load();
    state.selection = selection;
    save(state);
  },
  saveTopics: async (text) => {
    const state = load();
    state.topics.text = text;
    save(state);
    return state.topics;
  },
  refreshTopics: async () => {
    const state = load();
    state.topics.fetched = [];
    state.topics.fetchedAt = new Date().toISOString();
    state.topics.sourceNote = null;
    state.topics.lastError = "浏览器预览不去拉公开热榜，也不编造热榜。把热点粘贴到下面即可。";
    save(state);
    return state.topics;
  },
  analyzeUrl: async (url) => {
    const plan = planVideoUrl(url);
    if (!plan.ok) throw new Error(plan.reason || "链接无效。");
    return {
      id: crypto.randomUUID(),
      title: plan.platform === "视频号" ? "视频号链接：公开页经常只有二维码" : `${plan.platform} 链接`,
      platform: plan.platform,
      sourceUrl: url,
      filePath: "",
      transcript: "",
      notes: "",
      limitation: `${plan.caution} 浏览器预览没有去请求这个页面。`,
      builtin: false,
      createdAt: new Date().toISOString(),
    };
  },
  analyzeVideo: async (draft) => ({
    id: crypto.randomUUID(),
    title: draft.name,
    platform: "本地视频",
    sourceUrl: "",
    filePath: draft.filePath || "",
    transcript: "",
    notes: `已选择 ${draft.name}，约 ${(draft.size / (1024 * 1024)).toFixed(1)} MB。预览模式不做画面识别。`,
    limitation: "预览模式不上传视频，也不调用 ffprobe。",
    builtin: false,
    createdAt: new Date().toISOString(),
  }),
  saveReference: async (reference) => {
    const state = load();
    const next = { ...reference, builtin: false, id: reference.id || crypto.randomUUID() };
    state.references = [next, ...state.references.filter((item) => item.id !== next.id)];
    save(state);
  },
  deleteReference: async (id) => {
    if (id === "builtin-ref-huabingshi") throw new Error("预置参考不能删除。");
    const state = load();
    state.references = state.references.filter((item) => item.id !== id);
    save(state);
  },
  importSkill: async (draft) => {
    const bytes = Uint8Array.from(atob(draft.dataBase64), (char) => char.charCodeAt(0));
    const lower = draft.filename.toLowerCase();
    let text = "";
    if (lower.endsWith(".docx")) text = (await mammoth.extractRawText({ arrayBuffer: bytes.buffer })).value;
    else text = new TextDecoder().decode(bytes);
    text = text.trim();
    if (!text) throw new Error("这个文件里没有可读的文字。");
    const skill = { id: crypto.randomUUID(), name: draft.filename, filename: draft.filename, text };
    const state = load();
    state.imported.push(skill);
    save(state);
    return {
      id: skill.id,
      name: skill.name,
      origin: "imported",
      sourceUrl: "",
      license: "用户导入，只存在这台电脑",
      stars: null,
      starsCheckedOn: null,
      why: "从本机导入。",
      filename: skill.filename,
    };
  },
  deleteSkill: async (id) => {
    const state = load();
    state.imported = state.imported.filter((item) => item.id !== id);
    state.selection.skillIds = state.selection.skillIds.filter((skillId) => skillId !== id);
    save(state);
  },
  getSkillText: async (id) => skillText(load(), id),
  upsertProfile: async (input: ProfileInput) => {
    const endpointError = validateEndpoint(input.endpoint);
    if (!input.name.trim()) throw new Error("请给这个模型起一个显示名称。");
    if (endpointError) throw new Error(endpointError);
    if (!input.model.trim()) throw new Error("请填写模型名。");
    const state = load();
    const existing = state.profiles.find((profile) => profile.id === input.id);
    let apiKey = existing?.apiKey ?? "";
    if (input.clearKey) apiKey = "";
    else if (input.apiKey?.trim()) apiKey = input.apiKey.trim();
    const profile: StoredProfile = {
      id: existing?.id ?? crypto.randomUUID(),
      name: input.name.trim(),
      provider: input.provider || "custom",
      endpoint: input.endpoint.trim(),
      model: input.model.trim(),
      apiKey,
      hasKey: false,
      keyHint: "",
    };
    state.profiles = existing
      ? state.profiles.map((item) => (item.id === profile.id ? profile : item))
      : [...state.profiles, profile];
    state.activeProfileId = state.activeProfileId ?? profile.id;
    save(state);
    return publish(profile);
  },
  deleteProfile: async (id) => {
    const state = load();
    state.profiles = state.profiles.filter((profile) => profile.id !== id);
    if (state.activeProfileId === id) state.activeProfileId = state.profiles[0]?.id ?? null;
    save(state);
  },
  setActiveProfile: async (id) => {
    const state = load();
    state.activeProfileId = id;
    save(state);
  },
  setTemperature: async (value) => {
    const state = load();
    state.temperature = value;
    save(state);
  },
  testProfile: async (input) => {
    const state = load();
    const stored = state.profiles.find((profile) => profile.id === input.id);
    const apiKey = input.apiKey?.trim() || stored?.apiKey || "";
    const endpoint = input.endpoint || stored?.endpoint || "";
    const model = input.model || stored?.model || "";
    const problem = profileReady({ endpoint, model, apiKey });
    if (problem) return { ok: false, message: problem };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const text = await callModel({
        endpoint,
        apiKey,
        model,
        temperature: 0,
        messages: [
          { role: "system", content: "只回复一个字：好" },
          { role: "user", content: "在吗" },
        ],
        signal: controller.signal,
      });
      return { ok: true, message: text.trim() ? "接口可用。密钥没有留在页面上。" : "接口有响应，但没有文字。" };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "测试失败。" };
    } finally {
      clearTimeout(timer);
    }
  },
  generate: async (input: GenerateInput) => {
    const state = load();
    const accounts = state.accounts.filter((account) => input.accountIds.includes(account.id) && account.enabled);
    if (!accounts.length) throw new Error("请至少选择一个已启用的账号。");
    const topics = input.useTopics ? state.topics.text.trim() : "";
    const reference = input.referenceId
      ? snapshot(state).references.find((item) => item.id === input.referenceId) ?? null
      : null;
    const fact = input.material.trim() || input.title.trim() || topics || reference?.transcript || reference?.notes || "";
    if (!fact) throw new Error("请写材料或标题，或选择参考视频、热点。没有内容时不会生成。");
    if (input.demo) {
      const built = buildDemoResult({ accounts, styleId: input.styleId, title: input.title, material: fact });
      const result = {
        warnings: built.warnings,
        pieces: built.pieces,
        raw: "",
        parsed: true,
        profileName: "演示模式",
        model: "prototype",
      };
      remember(state, input, result);
      progress?.({ message: "写完了。演示模式没有调用模型。" });
      return result;
    }
    const profile = state.profiles.find((item) => item.id === input.profileId);
    if (!profile) throw new Error("请先在设置里添加并选择一个模型。");
    const problem = profileReady(profile);
    if (problem) throw new Error(problem);
    activeJob?.abort();
    const job = new AbortController();
    activeJob = job;
    const warnings: string[] = [];
    const pieces: Piece[] = [];
    const rawParts: string[] = [];
    const benchmarks = state.benchmarks.filter((item) => input.benchmarkIds.includes(item.id));
    const skills = input.skillIds.map((id) => ({ meta: snapshot(state).skills.find((skill) => skill.id === id), text: "" })).flatMap((item) => {
      if (!item.meta) return [];
      try {
        return [{ meta: item.meta, text: skillText(state, item.meta.id) }];
      } catch {
        return [];
      }
    });
    try {
      for (const group of groupAccountsByLanguage(accounts)) {
        if (job.signal.aborted) throw new Error("已停止。");
        const language = languageLabel(outputLanguage(group[0]).code);
        progress?.({ message: `正在用 ${profile.name} / ${profile.model} 写${language}` });
        const built = buildGenerationMessages({
          styleId: input.styleId,
          accounts: group,
          benchmarks,
          skills,
          reference,
          title: input.title,
          material: input.material,
          topics,
        });
        warnings.push(...built.warnings);
        const text = await callModel({
          endpoint: profile.endpoint,
          apiKey: profile.apiKey,
          model: profile.model,
          temperature: state.temperature,
          messages: [
            { role: "system", content: built.system },
            { role: "user", content: built.user },
          ],
          signal: job.signal,
        });
        rawParts.push(text);
        const parsed = parseModelJson(text);
        warnings.push(...parsed.warnings);
        pieces.push(...parsed.pieces);
      }
    } finally {
      if (activeJob === job) activeJob = null;
    }
    if (!pieces.length) throw new Error(warnings.join("\n") || "模型没有返回成稿。");
    const result = {
      warnings,
      pieces,
      raw: rawParts.join("\n\n"),
      parsed: true,
      profileName: profile.name,
      model: profile.model,
    };
    remember(state, input, result);
    progress?.({ message: "写完了。" });
    return result;
  },
  cancelGenerate: async () => {
    activeJob?.abort();
  },
  deleteHistory: async (id) => {
    const state = load();
    state.history = state.history.filter((item) => item.id !== id);
    save(state);
  },
  exportMarkdown: async (markdown) => {
    await navigator.clipboard.writeText(markdown);
    return { canceled: false, filePath: "已复制到剪贴板（浏览器预览不能弹出保存窗口）" };
  },
  openExternal: async (url) => {
    window.open(url, "_blank", "noopener");
  },
  revealDataDir: async () => {
    window.alert("网页原型的密钥在这台浏览器的 localStorage，键名 jingan-preview。桌面版的密钥在 %APPDATA%\\Jingan。");
  },
  onProgress: (callback) => {
    progress = callback;
    return () => {
      if (progress === callback) progress = null;
    };
  },
};
