import { app, BrowserWindow } from "electron";
import fs from "fs";
import path from "path";
import { registerIpc } from "./ipc";
import { DeskStore } from "./store";

app.setPath("userData", path.join(app.getPath("appData"), "Jingan"));

let window: BrowserWindow | null = null;

function iconPath(): string {
  const packaged = path.join(process.resourcesPath, "icon.png");
  const dev = path.join(__dirname, "../../build/icon.png");
  return fs.existsSync(packaged) ? packaged : dev;
}

async function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: "镜案",
    backgroundColor: "#f3ecdf",
    autoHideMenuBar: true,
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  window.setMenuBarVisibility(false);
  if (process.env.ELECTRON_DEV === "1") await window.loadURL("http://127.0.0.1:5173");
  else await window.loadFile(path.join(__dirname, "../renderer/index.html"));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    registerIpc({
      store: new DeskStore(app.getPath("userData")),
      version: app.getVersion(),
      getWindow: () => window,
    });
    return createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
