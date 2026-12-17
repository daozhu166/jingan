import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const docs = path.join(root, "docs");
const port = 4179;
const failures = [];
const consoleErrors = [];
const pageErrors = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function assertRelativeAssets() {
  const files = walk(docs).filter((file) => /\.(html|js|css)$/.test(file));
  const bad = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (/(?:src|href)=["']\//.test(text) || /["'(]\/assets\//.test(text)) bad.push(path.relative(root, file));
  }
  if (bad.length) throw new Error(`Root-absolute asset URLs in ${bad.join(", ")}`);
}

function startServer(dir) {
  const child = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return child;
}

async function waitForServer() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/jingan/`);
      if (response.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("The /jingan/ server did not start.");
}

assertRelativeAssets();
const serveRoot = mkdtempSync(path.join(tmpdir(), "jingan-pages-"));
cpSync(docs, path.join(serveRoot, "jingan"), { recursive: true });
const server = startServer(serveRoot);

try {
  await waitForServer();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("response", (response) => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto(`http://127.0.0.1:${port}/jingan/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "写文案" }).waitFor();
  await page.screenshot({ path: "/opt/cursor/artifacts/web-demo-home.png" });

  const pages = [
    ["参考视频", "参考视频"],
    ["对标账号", "对标账号"],
    ["技能库", "技能库"],
    ["我的账号", "我的账号"],
    ["热点", "热点"],
    ["成稿", "成稿"],
    ["设置", "设置"],
    ["写文案", "写文案"],
  ];
  for (const [nav, heading] of pages) {
    await page.getByRole("button", { name: nav, exact: true }).click();
    await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  }

  await page.getByRole("button", { name: "技能库", exact: true }).click();
  await page.getByText("短视频文案技能库 v2").waitFor();
  await page.getByText("职业画饼师").first().waitFor();
  await page.getByText("Humanizer").waitFor();
  await page.getByRole("button", { name: "我的账号", exact: true }).click();
  await page.getByText("35xiaoju").first().waitFor();
  await page.getByText("岛主汉堡研究局").first().waitFor();
  await page.getByRole("row", { name: /X/ }).getByText("mzk188").waitFor();
  const tiktok = page.getByRole("row", { name: /TikTok/ });
  if (!(await tiktok.innerText()).includes("关闭")) throw new Error("TikTok should start disabled.");

  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByPlaceholder("例如：日常用 DeepSeek").fill("日常");
  await page.locator("input[type='password']").fill("browser-demo-key-alpha-1234");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText("••••••••1234").waitFor();
  await page.getByRole("button", { name: "新建另一个" }).click();
  await page.getByPlaceholder("例如：日常用 DeepSeek").fill("备用");
  await page.locator("select").first().selectOption("dashscope");
  await page.locator("input[type='password']").fill("browser-demo-key-beta-5678");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText("••••••••5678").waitFor();
  const bodyAfterSave = await page.locator("body").innerText();
  if (bodyAfterSave.includes("browser-demo-key-alpha-1234") || bodyAfterSave.includes("browser-demo-key-beta-5678")) {
    throw new Error("A full API key is visible after save.");
  }
  await page.locator("article", { hasText: "备用" }).getByRole("button", { name: "生成时用这个" }).click();
  await page.locator("article", { hasText: "备用" }).getByText("当前使用").waitFor();

  await page.getByRole("button", { name: "写文案", exact: true }).click();
  await page.locator("select").nth(1).selectOption("drama");
  await page.getByText("这个风格会写成对白场面").waitFor();
  await page.getByRole("checkbox", { name: "万店陈志强" }).check();
  await page.getByRole("checkbox", { name: "Humanizer" }).check();
  await page.getByPlaceholder("事实、观点、知识点").fill("老板只想先问清房租。");
  await page.getByRole("button", { name: "演示模式" }).click();
  await page.getByText("老板：老板只想先问清房租。").first().waitFor();
  await page.getByText("演示模式，没有调用模型，密钥没有被发送。").waitFor();
  await page.locator(".script").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/web-demo-result.png" });

  await page.getByRole("checkbox", { name: /抖音/ }).uncheck();
  await page.getByRole("checkbox", { name: /视频号/ }).uncheck();
  await page.getByRole("checkbox", { name: /^X / }).check();
  await page.getByRole("button", { name: "演示模式" }).click();
  await page.getByText("Owner: The only fact in the notes is this: 老板只想先问清房租。").waitFor();
  await page.getByText("Don't make that bigger than it is.").waitFor();

  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await page.getByText("••••••••1234").waitFor();
  await page.getByText("••••••••5678").waitFor();
  await page.locator("article", { hasText: "备用" }).getByText("当前使用").waitFor();
  const stored = await page.evaluate(() => localStorage.getItem("jingan-preview") || "");
  if (!stored.includes("browser-demo-key-alpha-1234") || !stored.includes("browser-demo-key-beta-5678")) {
    throw new Error("Saved keys did not persist in localStorage.");
  }
  if ((await page.locator("body").innerText()).includes("browser-demo-key-alpha-1234")) {
    throw new Error("The stored key is visible after reload.");
  }
  await page.getByRole("button", { name: "成稿", exact: true }).click();
  await page.getByText("演示模式").first().waitFor();
  await page.getByRole("button", { name: "查看" }).first().click();
  await page.getByText("Don't make that bigger than it is.").waitFor();

  await browser.close();
} finally {
  server.kill("SIGTERM");
  rmSync(serveRoot, { recursive: true, force: true });
}

if (failures.length || consoleErrors.length || pageErrors.length) {
  console.error(JSON.stringify({ failures, consoleErrors, pageErrors }, null, 2));
  process.exit(1);
}
console.log("web demo e2e passed");
