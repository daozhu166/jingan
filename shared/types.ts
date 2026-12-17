export type Origin = "builtin" | "github" | "imported";

export type SkillMeta = {
  id: string;
  name: string;
  origin: Origin;
  sourceUrl: string;
  license: string;
  stars: number | null;
  starsCheckedOn: string | null;
  why: string;
  filename: string;
};

export type Account = {
  id: string;
  platform: string;
  name: string;
  handle: string;
  country: string;
  language: string;
  enabled: boolean;
  optional: boolean;
  notes: string;
};

export type Benchmark = {
  id: string;
  name: string;
  category: string;
  formula: string;
  moves: string;
  avoid: string;
  builtin: boolean;
};

export type Reference = {
  id: string;
  title: string;
  platform: string;
  sourceUrl: string;
  filePath: string;
  transcript: string;
  notes: string;
  limitation: string;
  builtin: boolean;
  createdAt: string;
};

export type HotItem = {
  title: string;
  source: string;
};

export type TopicState = {
  text: string;
  fetched: HotItem[];
  fetchedAt: string | null;
  lastError: string | null;
  sourceNote: string | null;
};

export type PublicProfile = {
  id: string;
  name: string;
  provider: string;
  endpoint: string;
  model: string;
  hasKey: boolean;
  keyHint: string;
};

export type StoredProfile = PublicProfile & {
  apiKey: string;
};

export type ProfileInput = {
  id?: string;
  name: string;
  provider: string;
  endpoint: string;
  model: string;
  apiKey?: string;
  clearKey?: boolean;
};

export type Piece = {
  accountId: string;
  title: string;
  coverLine: string;
  hook: string;
  script: string;
  caption: string;
  hashtags: string[];
  pinnedComment: string;
  shotNotes: string;
  sourcedFacts: string[];
  omittedBecauseUnverified: string[];
};

export type HistoryItem = {
  id: string;
  createdAt: string;
  styleId: string;
  profileName: string;
  model: string;
  title: string;
  warnings: string[];
  pieces: Piece[];
};

export type Selection = {
  skillIds: string[];
  styleId: string;
  accountIds: string[];
  benchmarkIds: string[];
  referenceId: string;
  useTopics: boolean;
};

export type Snapshot = {
  accounts: Account[];
  benchmarks: Benchmark[];
  skills: SkillMeta[];
  references: Reference[];
  topics: TopicState;
  profiles: PublicProfile[];
  activeProfileId: string | null;
  temperature: number;
  selection: Selection;
  history: HistoryItem[];
  dataDir: string;
  version: string;
};

export type GenerateInput = {
  profileId: string;
  styleId: string;
  accountIds: string[];
  benchmarkIds: string[];
  skillIds: string[];
  referenceId: string;
  title: string;
  material: string;
  useTopics: boolean;
  demo?: boolean;
};

export type GenerateResult = {
  warnings: string[];
  pieces: Piece[];
  raw: string;
  parsed: boolean;
  profileName: string;
  model: string;
};

export type ProgressPayload = {
  message: string;
};

export type TestProfileInput = {
  id?: string;
  endpoint: string;
  model: string;
  apiKey?: string;
};

export type SkillDraft = {
  filename: string;
  dataBase64: string;
};

export type VideoDraft = {
  name: string;
  size: number;
  headBase64: string;
  tailBase64: string;
  filePath?: string;
};
