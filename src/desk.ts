import type { DeskApi } from "../shared/desk";

export function isBrowserRuntime(): boolean {
  return typeof window === "undefined" || !window.desk;
}

export async function loadDesk(): Promise<DeskApi> {
  if (window.desk) return window.desk;
  const mod = await import("./devMock");
  return mod.browserDesk;
}
