import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from "electron";
import fs from "fs";
import path from "path";
import { groupAccountsByLanguage, languageLabel, outputLanguage } from "../shared/accounts";
import { completeChat, generationSignal } from "./chat";
import { builtinReference, bundledSkillText, bundledSkills, resolveSkillsRoot } from "./library";
import { extractSkillText, skillTitle } from "./skillFile";
import { DeskStore } from "./store";
import { refreshPublicTopics } from "./topics";
import { analyzeUrl, analyzeVideoParts } from "./videoWork";
import { profileReady } from "../shared/providers";
import { buildDemoResult } from "../shared/demoCopy";
import { buildGenerationMessages } from "../shared/prompt";
import { parseModelJson } from "../shared/jsonOutput";
import type {
  Account,
  Benchmark,
  GenerateInput,
  GenerateResult,
  Piece,
  ProfileInput,
  Reference,
  Selection,
  SkillDraft,
  SkillMeta,
  Snapshot,
  TestProfileInput,
  VideoDraft,
} from "../shared/types";

type ImportedSkill = {
  id: string;
  name: string;
  filename: string;
  text: string;
  importedAt: string;
};

let currentJob: AbortController | null = null;

export function registerIpc(options: { store: DeskStore; version: string; getWindow: () => BrowserWindow | null }) {
  const { store, version } = options;
  const skillsRoot = resolveSkillsRoot();

  const snapshot = (): Snapshot => ({
    accounts: store.accounts(),
    benchmarks: store.benchmarks(),
    skills: [...bundledSkills(skillsRoot), ...listImported(store)],
    references: [builtinReference(skillsRoot), ...store.references()],
    topics: store.topics(),
    profiles: store.listProfiles(),
    activeProfileId: store.activeProfileId(),
    temperature: store.temperature(),
    selection: store.selection(),
    history: store.history(),
    dataDir: store.dataDir,
    version,
  });

  ipcMain.handle("snapshot", () => snapshot());
  ipcMain.handle("saveAccounts", (_event, accounts: Account[]) => {
    store.saveAccounts(accounts.filter((account) => account.id && account.name && account.platform));
  });
  ipcMain.handle("restoreAccounts", () => store.restoreAccounts());
  ipcMain.handle("saveBenchmarks", (_event, benchmarks: Benchmark[]) => {
    store.saveBenchmarks(benchmarks.filter((item) => item.id && item.name));
  });
  ipcMain.handle("restoreBenchmarks", () => store.restoreBenchmarks());
  ipcMain.handle("saveSelection", (_event, selection: Selection) => store.saveSelection(selection));
  ipcMain.handle("saveTopics", (_event, text: string) => {
    const topics = store.topics();
    topics.text = String(text ?? "").slice(0, 20_000);
    store.saveTopics(topics);
    return store.topics();
  });
  ipcMain.handle("refreshTopics", async () => {
    const result = await refreshPublicTopics();
    const topics = store.topics();
    topics.fetched = result.items;
    topics.fetchedAt = new Date().toISOString();
    topics.lastError = result.error;
    topics.sourceNote = result.note;
    store.saveTopics(topics);
    return store.topics();
  });
  ipcMain.handle("analyzeUrl", (_event, url: string) => analyzeUrl(String(url ?? "")));
  ipcMain.handle("analyzeVideo", (_event, draft: VideoDraft) => {
    if ((draft.headBase64?.length ?? 0) > 4_000_000 || (draft.tailBase64?.length ?? 0) > 4_000_000) {
      throw new Error("视频片段太大。应用只读取文件头来判断时长。");
    }
    return analyzeVideoParts({
      name: draft.name || "视频",
      size: draft.size || 0,
      head: Buffer.from(draft.headBase64 || "", "base64"),
      tail: Buffer.from(draft.tailBase64 || "", "base64"),
      filePath: draft.filePath,
    });
  });
  ipcMain.handle("saveReference", (_event, reference: Reference) => {
    const next = { ...reference, builtin: false };
    if (!next.id || next.id === "builtin-ref-huabingshi") next.id = crypto.randomUUID();
    const others = store.references().filter((item) => item.id !== next.id);
    store.saveReferences([next, ...others]);
  });
  ipcMain.handle("deleteReference", (_event, id: string) => {
    if (id === "builtin-ref-huabingshi") throw new Error("预置参考不能删除。不选它即可。");
    store.saveReferences(store.references().filter((item) => item.id !== id));
  });
  ipcMain.handle("importSkill", async (_event, draft: SkillDraft) => {
    if ((draft.dataBase64?.length ?? 0) > 12_000_000) throw new Error("文件太大。");
    const data = Buffer.from(draft.dataBase64 || "", "base64");
    const text = await extractSkillText(draft.filename || "skill.md", data);
    const skill: ImportedSkill = {
      id: crypto.randomUUID(),
      name: skillTitle(draft.filename || "skill.md", text),
      filename: path.basename(draft.filename || "skill.md"),
      text,
      importedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(store.importedSkillDir(), `${skill.id}.json`), JSON.stringify(skill), { encoding: "utf8", mode: 0o600 });
    return toImportedMeta(skill);
  });
  ipcMain.handle("deleteSkill", (_event, id: string) => {
    const file = path.join(store.importedSkillDir(), `${path.basename(id)}.json`);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    const selection = store.selection();
    selection.skillIds = selection.skillIds.filter((skillId) => skillId !== id);
    store.saveSelection(selection);
  });
  ipcMain.handle("getSkillText", (_event, id: string) => {
    const imported = readImported(store, id);
    if (imported) return imported.text;
    const text = bundledSkillText(skillsRoot, id);
    if (text == null) throw new Error("没有找到这个技能。");
    return text;
  });
  ipcMain.handle("upsertProfile", (_event, input: ProfileInput) => store.upsertProfile(input));
  ipcMain.handle("deleteProfile", (_event, id: string) => store.deleteProfile(id));
  ipcMain.handle("setActiveProfile", (_event, id: string) => store.setActiveProfile(id));
  ipcMain.handle("setTemperature", (_event, value: number) => store.setTemperature(Number(value)));
  ipcMain.handle("testProfile", async (_event, input: TestProfileInput) => testProfile(store, input));
  ipcMain.handle("generate", (event, input: GenerateInput) => generate(event, store, skillsRoot, input));
  ipcMain.handle("cancelGenerate", () => {
    currentJob?.abort("user");
  });
  ipcMain.handle("deleteHistory", (_event, id: string) => store.deleteHistory(id));
  ipcMain.handle("exportMarkdown", async (_event, markdown: string, filename: string) => {
    const parent = options.getWindow();
    const optionsDialog = {
      defaultPath: filename || "成稿.md",
      filters: [{ name: "Markdown", extensions: ["md"] }],
    };
    const result = parent ? await dialog.showSaveDialog(parent, optionsDialog) : await dialog.showSaveDialog(optionsDialog);
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, markdown, "utf8");
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle("openExternal", (_event, url: string) => {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("只能打开网页链接。");
    return shell.openExternal(parsed.toString());
  });
  ipcMain.handle("revealDataDir", () => shell.openPath(store.dataDir));
}

async function testProfile(store: DeskStore, input: TestProfileInput): Promise<{ ok: boolean; message: string }> {
  const stored = input.id ? store.getProfileSecret(input.id) : null;
  const apiKey = input.apiKey?.trim() ? input.apiKey.trim() : stored?.apiKey ?? "";
  const endpoint = input.endpoint?.trim() || stored?.endpoint || "";
  const model = input.model?.trim() || stored?.model || "";
  const problem = profileReady({ endpoint, model, apiKey });
  if (problem) return { ok: false, message: problem };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), 30_000);
  try {
    const text = await completeChat({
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
    return { ok: true, message: text.trim() ? "接口可用。" : "接口有响应，但没有文字。" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "测试失败。" };
  } finally {
    clearTimeout(timer);
  }
}

async function generate(
  event: IpcMainInvokeEvent,
  store: DeskStore,
  skillsRoot: string,
  input: GenerateInput,
): Promise<GenerateResult> {
  if (input.demo) return generateDemo(event, store, skillsRoot, input);
  const profile = store.getProfileSecret(input.profileId);
  if (!profile) throw new Error("请先在设置里添加并选择一个模型。");
  const problem = profileReady(profile);
  if (problem) throw new Error(problem);
  const accounts = store.accounts().filter((account) => input.accountIds.includes(account.id) && account.enabled);
  if (!accounts.length) throw new Error("请至少选择一个已启用的账号。");
  const topics = input.useTopics ? store.topics().text.trim() : "";
  const reference = findReference(store, skillsRoot, input.referenceId);
  if (!input.material.trim() && !input.title.trim() && !topics && !reference) {
    throw new Error("请写材料或标题，或选择参考视频、热点。没有内容时不会生成。");
  }
  store.saveSelection({
    skillIds: input.skillIds,
    styleId: input.styleId,
    accountIds: input.accountIds,
    benchmarkIds: input.benchmarkIds,
    referenceId: input.referenceId,
    useTopics: input.useTopics,
  });
  store.setActiveProfile(profile.id);

  currentJob?.abort("user");
  currentJob = new AbortController();
  const job = currentJob;
  const warnings: string[] = [];
  const pieces: Piece[] = [];
  const rawParts: string[] = [];
  const benchmarks = store.benchmarks().filter((item) => input.benchmarkIds.includes(item.id));
  const skills = input.skillIds
    .map((id) => {
      const imported = readImported(store, id);
      if (imported) {
        return {
          meta: toImportedMeta(imported),
          text: imported.text,
        };
      }
      const meta = bundledSkills(skillsRoot).find((item) => item.id === id);
      const text = bundledSkillText(skillsRoot, id);
      if (!meta || text == null) return null;
      return { meta, text };
    })
    .filter((item): item is { meta: SkillMeta; text: string } => Boolean(item));

  try {
    for (const group of groupAccountsByLanguage(accounts)) {
      if (job.signal.aborted) throw new Error("已停止。");
      const language = languageLabel(outputLanguage(group[0]).code);
      const names = group.map((account) => account.name).join("、");
      event.sender.send("gen-progress", { message: `正在用 ${profile.name} / ${profile.model} 写${language}：${names}` });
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
      const { signal, cancelTimer } = generationSignal(job.signal);
      try {
        const text = await completeChat({
          endpoint: profile.endpoint,
          apiKey: profile.apiKey,
          model: profile.model,
          temperature: store.temperature(),
          messages: [
            { role: "system", content: built.system },
            { role: "user", content: built.user },
          ],
          signal,
          onDelta: (value) => event.sender.send("gen-progress", { message: `正在写${language}…已收到 ${value.length} 字` }),
        });
        rawParts.push(text);
        const parsed = parseModelJson(text);
        warnings.push(...parsed.warnings);
        pieces.push(...parsed.pieces);
      } catch (error) {
        const message = error instanceof Error ? error.message : "生成失败";
        if (message === "已停止。" || message === "模型太久没有返回。") throw error;
        warnings.push(`${language}账号没有生成：${message}`);
      } finally {
        cancelTimer();
      }
    }
  } finally {
    if (currentJob === job) currentJob = null;
  }

  if (!pieces.length && warnings.some((warning) => warning.includes("没有生成"))) {
    throw new Error(warnings.filter((warning) => warning.includes("没有生成")).join("\n"));
  }
  const result: GenerateResult = {
    warnings,
    pieces,
    raw: rawParts.join("\n\n"),
    parsed: pieces.length > 0,
    profileName: profile.name,
    model: profile.model,
  };
  store.addHistory({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    styleId: input.styleId,
    profileName: profile.name,
    model: profile.model,
    title: input.title.trim() || pieces[0]?.title || "未命名",
    warnings,
    pieces,
  });
  event.sender.send("gen-progress", { message: "写完了。" });
  return result;
}

function generateDemo(
  event: IpcMainInvokeEvent,
  store: DeskStore,
  skillsRoot: string,
  input: GenerateInput,
): GenerateResult {
  const accounts = store.accounts().filter((account) => input.accountIds.includes(account.id) && account.enabled);
  if (!accounts.length) throw new Error("请至少选择一个已启用的账号。");
  const topics = input.useTopics ? store.topics().text.trim() : "";
  const reference = findReference(store, skillsRoot, input.referenceId);
  const fact = input.material.trim() || input.title.trim() || topics || reference?.transcript || reference?.notes || "";
  if (!fact) throw new Error("请写材料或标题，或选择参考视频、热点。没有内容时不会生成。");
  store.saveSelection({
    skillIds: input.skillIds,
    styleId: input.styleId,
    accountIds: input.accountIds,
    benchmarkIds: input.benchmarkIds,
    referenceId: input.referenceId,
    useTopics: input.useTopics,
  });
  const built = buildDemoResult({ accounts, styleId: input.styleId, title: input.title, material: fact });
  const result: GenerateResult = {
    warnings: built.warnings,
    pieces: built.pieces,
    raw: "",
    parsed: true,
    profileName: "演示模式",
    model: "prototype",
  };
  store.addHistory({
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    styleId: input.styleId,
    profileName: result.profileName,
    model: result.model,
    title: input.title.trim() || "演示模式",
    warnings: result.warnings,
    pieces: result.pieces,
  });
  event.sender.send("gen-progress", { message: "写完了。演示模式没有调用模型。" });
  return result;
}

function findReference(store: DeskStore, skillsRoot: string, id: string): Reference | null {
  if (!id) return null;
  if (id === "builtin-ref-huabingshi") return builtinReference(skillsRoot);
  return store.references().find((item) => item.id === id) ?? null;
}

function listImported(store: DeskStore): SkillMeta[] {
  return fs
    .readdirSync(store.importedSkillDir())
    .filter((file) => file.endsWith(".json"))
    .map((file) => readImportedFile(path.join(store.importedSkillDir(), file)))
    .filter((item): item is ImportedSkill => Boolean(item))
    .map(toImportedMeta);
}

function readImported(store: DeskStore, id: string): ImportedSkill | null {
  return readImportedFile(path.join(store.importedSkillDir(), `${path.basename(id)}.json`));
}

function readImportedFile(file: string): ImportedSkill | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as ImportedSkill;
  } catch {
    return null;
  }
}

function toImportedMeta(skill: ImportedSkill): SkillMeta {
  return {
    id: skill.id,
    name: skill.name,
    origin: "imported",
    sourceUrl: "",
    license: "用户导入，只存在这台电脑",
    stars: null,
    starsCheckedOn: null,
    why: `从 ${skill.filename} 导入，下次不用再传。`,
    filename: skill.filename,
  };
}
