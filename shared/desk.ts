import type {
  Account,
  Benchmark,
  GenerateInput,
  GenerateResult,
  ProfileInput,
  ProgressPayload,
  PublicProfile,
  Reference,
  Selection,
  SkillDraft,
  SkillMeta,
  Snapshot,
  TestProfileInput,
  TopicState,
  VideoDraft,
} from "./types";

export type DeskApi = {
  snapshot: () => Promise<Snapshot>;
  saveAccounts: (accounts: Account[]) => Promise<void>;
  restoreAccounts: () => Promise<void>;
  saveBenchmarks: (benchmarks: Benchmark[]) => Promise<void>;
  restoreBenchmarks: () => Promise<void>;
  saveSelection: (selection: Selection) => Promise<void>;
  saveTopics: (text: string) => Promise<TopicState>;
  refreshTopics: () => Promise<TopicState>;
  analyzeUrl: (url: string) => Promise<Reference>;
  analyzeVideo: (draft: VideoDraft) => Promise<Reference>;
  saveReference: (reference: Reference) => Promise<void>;
  deleteReference: (id: string) => Promise<void>;
  importSkill: (draft: SkillDraft) => Promise<SkillMeta>;
  deleteSkill: (id: string) => Promise<void>;
  getSkillText: (id: string) => Promise<string>;
  upsertProfile: (input: ProfileInput) => Promise<PublicProfile>;
  deleteProfile: (id: string) => Promise<void>;
  setActiveProfile: (id: string) => Promise<void>;
  setTemperature: (value: number) => Promise<void>;
  testProfile: (input: TestProfileInput) => Promise<{ ok: boolean; message: string }>;
  generate: (input: GenerateInput) => Promise<GenerateResult>;
  cancelGenerate: () => Promise<void>;
  deleteHistory: (id: string) => Promise<void>;
  exportMarkdown: (markdown: string, filename: string) => Promise<{ canceled: boolean; filePath?: string }>;
  openExternal: (url: string) => Promise<void>;
  revealDataDir: () => Promise<void>;
  onProgress: (callback: (payload: ProgressPayload) => void) => () => void;
};
