import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { DeskApi } from "../shared/desk";
import type { ProgressPayload } from "../shared/types";

const desk: DeskApi = {
  snapshot: () => ipcRenderer.invoke("snapshot"),
  saveAccounts: (accounts) => ipcRenderer.invoke("saveAccounts", accounts),
  restoreAccounts: () => ipcRenderer.invoke("restoreAccounts"),
  saveBenchmarks: (benchmarks) => ipcRenderer.invoke("saveBenchmarks", benchmarks),
  restoreBenchmarks: () => ipcRenderer.invoke("restoreBenchmarks"),
  saveSelection: (selection) => ipcRenderer.invoke("saveSelection", selection),
  saveTopics: (text) => ipcRenderer.invoke("saveTopics", text),
  refreshTopics: () => ipcRenderer.invoke("refreshTopics"),
  analyzeUrl: (url) => ipcRenderer.invoke("analyzeUrl", url),
  analyzeVideo: (draft) => ipcRenderer.invoke("analyzeVideo", draft),
  saveReference: (reference) => ipcRenderer.invoke("saveReference", reference),
  deleteReference: (id) => ipcRenderer.invoke("deleteReference", id),
  importSkill: (draft) => ipcRenderer.invoke("importSkill", draft),
  deleteSkill: (id) => ipcRenderer.invoke("deleteSkill", id),
  getSkillText: (id) => ipcRenderer.invoke("getSkillText", id),
  upsertProfile: (input) => ipcRenderer.invoke("upsertProfile", input),
  deleteProfile: (id) => ipcRenderer.invoke("deleteProfile", id),
  setActiveProfile: (id) => ipcRenderer.invoke("setActiveProfile", id),
  setTemperature: (value) => ipcRenderer.invoke("setTemperature", value),
  testProfile: (input) => ipcRenderer.invoke("testProfile", input),
  generate: (input) => ipcRenderer.invoke("generate", input),
  cancelGenerate: () => ipcRenderer.invoke("cancelGenerate"),
  deleteHistory: (id) => ipcRenderer.invoke("deleteHistory", id),
  exportMarkdown: (markdown, filename) => ipcRenderer.invoke("exportMarkdown", markdown, filename),
  openExternal: (url) => ipcRenderer.invoke("openExternal", url),
  revealDataDir: () => ipcRenderer.invoke("revealDataDir"),
  onProgress: (callback) => {
    const listener = (_event: unknown, payload: ProgressPayload) => callback(payload);
    ipcRenderer.on("gen-progress", listener);
    return () => ipcRenderer.removeListener("gen-progress", listener);
  },
};

contextBridge.exposeInMainWorld("desk", desk);
contextBridge.exposeInMainWorld("jinganPath", {
  forFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return "";
    }
  },
});
