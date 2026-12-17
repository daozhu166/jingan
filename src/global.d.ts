import type { DeskApi } from "../shared/desk";

declare global {
  interface Window {
    desk?: DeskApi;
    jinganPath?: { forFile: (file: File) => string };
  }
}

declare module "*.png" {
  const src: string;
  export default src;
}

export {};
