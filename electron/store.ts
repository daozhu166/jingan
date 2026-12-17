import fs from "fs";
import path from "path";
import { DEFAULT_ACCOUNT_IDS, PRESET_ACCOUNTS } from "../shared/accounts";
import { PRESET_BENCHMARKS } from "../shared/benchmarks";
import { clampTemperature, maskSecret, validateEndpoint } from "../shared/providers";
import type {
  Account,
  Benchmark,
  HistoryItem,
  ProfileInput,
  PublicProfile,
  Reference,
  Selection,
  StoredProfile,
  TopicState,
} from "../shared/types";

type SettingsFile = {
  activeProfileId: string | null;
  temperature: number;
  profiles: StoredProfile[];
};

const EMPTY_TOPICS: TopicState = {
  text: "",
  fetched: [],
  fetchedAt: null,
  lastError: null,
  sourceNote: null,
};

const DEFAULT_SELECTION: Selection = {
  skillIds: [],
  styleId: "data-voice",
  accountIds: DEFAULT_ACCOUNT_IDS,
  benchmarkIds: [],
  referenceId: "",
  useTopics: true,
};

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    const broken = `${file}.broken-${Date.now()}`;
    try {
      fs.renameSync(file, broken);
    } catch {
      /* keep going with fallback */
    }
    return fallback;
  }
}

function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), { encoding: "utf8", mode: 0o600 });
}

export function toPublicProfile(profile: StoredProfile): PublicProfile {
  const apiKey = typeof profile.apiKey === "string" ? profile.apiKey.trim() : "";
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

export class DeskStore {
  constructor(private readonly root: string) {
    fs.mkdirSync(root, { recursive: true });
  }

  get dataDir(): string {
    return this.root;
  }

  private file(name: string): string {
    return path.join(this.root, name);
  }

  private settings(): SettingsFile {
    const value = readJson<SettingsFile>(this.file("settings.json"), {
      activeProfileId: null,
      temperature: 0.7,
      profiles: [],
    });
    value.temperature = clampTemperature(value.temperature);
    value.profiles = Array.isArray(value.profiles) ? value.profiles : [];
    return value;
  }

  private writeSettings(value: SettingsFile) {
    writeJson(this.file("settings.json"), value);
  }

  listProfiles(): PublicProfile[] {
    return this.settings().profiles.map(toPublicProfile);
  }

  getProfileSecret(id: string): StoredProfile | null {
    return this.settings().profiles.find((profile) => profile.id === id) ?? null;
  }

  activeProfileId(): string | null {
    const settings = this.settings();
    if (settings.profiles.some((profile) => profile.id === settings.activeProfileId)) return settings.activeProfileId;
    return settings.profiles[0]?.id ?? null;
  }

  temperature(): number {
    return this.settings().temperature;
  }

  setTemperature(value: number) {
    const settings = this.settings();
    settings.temperature = clampTemperature(value);
    this.writeSettings(settings);
  }

  setActiveProfile(id: string) {
    const settings = this.settings();
    if (!settings.profiles.some((profile) => profile.id === id)) {
      throw new Error("没有这个模型配置。");
    }
    settings.activeProfileId = id;
    this.writeSettings(settings);
  }

  upsertProfile(input: ProfileInput): PublicProfile {
    const name = input.name.trim();
    const endpoint = input.endpoint.trim();
    const model = input.model.trim();
    if (!name) throw new Error("请给这个模型起一个显示名称。");
    const endpointError = validateEndpoint(endpoint);
    if (endpointError) throw new Error(endpointError);
    if (!model) throw new Error("请填写模型名。");
    const settings = this.settings();
    const existing = input.id ? settings.profiles.find((profile) => profile.id === input.id) : undefined;
    let apiKey = typeof existing?.apiKey === "string" ? existing.apiKey : "";
    if (input.clearKey) apiKey = "";
    else if (input.apiKey && input.apiKey.trim()) apiKey = input.apiKey.trim();
    const profile: StoredProfile = {
      id: existing?.id ?? crypto.randomUUID(),
      name,
      provider: input.provider || "custom",
      endpoint,
      model,
      apiKey,
      hasKey: false,
      keyHint: "",
    };
    if (existing) {
      settings.profiles = settings.profiles.map((item) => (item.id === existing.id ? profile : item));
    } else {
      settings.profiles.push(profile);
      settings.activeProfileId = settings.activeProfileId ?? profile.id;
    }
    this.writeSettings(settings);
    return toPublicProfile(profile);
  }

  deleteProfile(id: string) {
    const settings = this.settings();
    settings.profiles = settings.profiles.filter((profile) => profile.id !== id);
    if (settings.activeProfileId === id) settings.activeProfileId = settings.profiles[0]?.id ?? null;
    this.writeSettings(settings);
  }

  accounts(): Account[] {
    const stored = readJson<{ seeded?: boolean; accounts?: Account[] }>(this.file("accounts.json"), {});
    if (!stored.seeded || !Array.isArray(stored.accounts)) {
      const accounts = PRESET_ACCOUNTS.map((account) => ({ ...account }));
      writeJson(this.file("accounts.json"), { seeded: true, accounts });
      return accounts;
    }
    return stored.accounts;
  }

  saveAccounts(accounts: Account[]) {
    writeJson(this.file("accounts.json"), { seeded: true, accounts });
  }

  restoreAccounts() {
    const current = this.accounts();
    const ids = new Set(current.map((account) => account.id));
    const merged = [...current];
    for (const preset of PRESET_ACCOUNTS) {
      if (!ids.has(preset.id)) merged.push({ ...preset });
    }
    this.saveAccounts(merged);
  }

  benchmarks(): Benchmark[] {
    const stored = readJson<{ seeded?: boolean; benchmarks?: Benchmark[] }>(this.file("benchmarks.json"), {});
    if (!stored.seeded || !Array.isArray(stored.benchmarks)) {
      const benchmarks = PRESET_BENCHMARKS.map((item) => ({ ...item }));
      writeJson(this.file("benchmarks.json"), { seeded: true, benchmarks });
      return benchmarks;
    }
    return stored.benchmarks;
  }

  saveBenchmarks(benchmarks: Benchmark[]) {
    writeJson(this.file("benchmarks.json"), { seeded: true, benchmarks });
  }

  restoreBenchmarks() {
    const current = this.benchmarks();
    const ids = new Set(current.map((item) => item.id));
    const merged = [...current];
    for (const preset of PRESET_BENCHMARKS) {
      if (!ids.has(preset.id)) merged.push({ ...preset });
    }
    this.saveBenchmarks(merged);
  }

  selection(): Selection {
    const stored = readJson<Partial<Selection>>(this.file("selection.json"), {});
    return { ...DEFAULT_SELECTION, ...stored, skillIds: stored.skillIds ?? [], accountIds: stored.accountIds ?? DEFAULT_ACCOUNT_IDS };
  }

  saveSelection(selection: Selection) {
    writeJson(this.file("selection.json"), selection);
  }

  topics(): TopicState {
    return { ...EMPTY_TOPICS, ...readJson<Partial<TopicState>>(this.file("topics.json"), {}) };
  }

  saveTopics(topics: TopicState) {
    writeJson(this.file("topics.json"), topics);
  }

  references(): Reference[] {
    const stored = readJson<{ references?: Reference[] }>(this.file("references.json"), {});
    return Array.isArray(stored.references) ? stored.references : [];
  }

  saveReferences(references: Reference[]) {
    writeJson(this.file("references.json"), { references });
  }

  history(): HistoryItem[] {
    const stored = readJson<{ items?: HistoryItem[] }>(this.file("history.json"), {});
    return Array.isArray(stored.items) ? stored.items : [];
  }

  addHistory(item: HistoryItem) {
    const items = [item, ...this.history()].slice(0, 40);
    writeJson(this.file("history.json"), { items });
  }

  deleteHistory(id: string) {
    writeJson(this.file("history.json"), { items: this.history().filter((item) => item.id !== id) });
  }

  importedSkillDir(): string {
    const dir = path.join(this.root, "imported-skills");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
}
