import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { outputLanguage, PRESET_ACCOUNTS } from "../shared/accounts";
import { PRESET_BENCHMARKS } from "../shared/benchmarks";
import { parseModelJson } from "../shared/jsonOutput";
import { mp4DurationSeconds, pageNeedsLogin, parseBaiduHot, parseHtmlMeta, parseSrt, parseZhihuHot, planVideoUrl, structureNotes } from "../shared/parse";
import { buildGenerationMessages } from "../shared/prompt";
import { maskSecret, profileReady, redactSecrets } from "../shared/providers";
import { DeskStore, toPublicProfile } from "../electron/store";
import { extractSkillText } from "../electron/skillFile";

const root = path.resolve(__dirname, "..");

describe("accounts and language", () => {
  it("presets the requested accounts and leaves TikTok off", () => {
    expect(PRESET_ACCOUNTS.map((account) => account.platform)).toEqual([
      "抖音",
      "视频号",
      "小红书",
      "X",
      "LinkedIn",
      "Facebook",
      "YouTube",
      "Instagram",
      "TikTok",
    ]);
    expect(PRESET_ACCOUNTS.find((account) => account.id === "douyin-35xiaoju")?.handle).toBe("35xiaoju");
    expect(PRESET_ACCOUNTS.find((account) => account.id === "channels-daozhu")?.name).toBe("岛主汉堡研究局");
    expect(PRESET_ACCOUNTS.find((account) => account.id === "x-mzk188")?.handle).toBe("@mzk188");
    const tiktok = PRESET_ACCOUNTS.find((account) => account.platform === "TikTok");
    expect(tiktok?.enabled).toBe(false);
    expect(tiktok?.optional).toBe(true);
    expect(PRESET_ACCOUNTS.filter((account) => account.platform !== "TikTok").every((account) => account.enabled)).toBe(true);
    expect(PRESET_BENCHMARKS).toHaveLength(9);
  });

  it("keeps Chinese platforms in Chinese and translates overseas accounts by their setting", () => {
    const douyin = { ...PRESET_ACCOUNTS[0], language: "en" };
    expect(outputLanguage(douyin).code).toBe("zh");
    expect(outputLanguage(douyin).directive).toContain("中文");
    const x = PRESET_ACCOUNTS.find((account) => account.platform === "X")!;
    expect(outputLanguage(x).code).toBe("en");
    expect(outputLanguage(x).directive).toContain("不要逐句硬译");
    expect(outputLanguage({ ...x, country: "日本", language: "ja" }).code).toBe("ja");
  });
});

describe("prompt rules", () => {
  it("requires dialogue for the situational style and forbids invented facts", () => {
    const { system, user } = buildGenerationMessages({
      styleId: "drama",
      accounts: [PRESET_ACCOUNTS[0], PRESET_ACCOUNTS[3]],
      benchmarks: [PRESET_BENCHMARKS[7]],
      skills: [],
      reference: null,
      title: "出海开店",
      material: "老板只想先问清房租。",
      topics: "",
    });
    expect(system).toContain("剧本对白");
    expect(system).toContain("不要写成讲解");
    expect(system).toContain("不要编造");
    expect(system).toContain("不是张科这次要发布的事实");
    expect(system).toContain("输出语言：中文");
    expect(system).toContain("输出语言：英语");
    expect(user).toContain("老板只想先问清房租。");
    expect(user).toContain("不要自己编一个热榜");
    expect(system).not.toContain("unit-test-secret");
  });
});

describe("parsers", () => {
  it("reads public page metadata and refuses a login wall", () => {
    const meta = parseHtmlMeta(`<html><head><meta property="og:title" content="职业画饼师"><meta name="description" content="饼不厌诈"></head></html>`);
    expect(meta.title).toBe("职业画饼师");
    expect(meta.description).toBe("饼不厌诈");
    expect(pageNeedsLogin("<html>请使用微信扫描二维码登录</html>", 200)).toMatch(/扫码|登录/);
    expect(planVideoUrl("https://weixin.qq.com/sph/AZ2P2wcwEX").caution).toMatch(/二维码/);
    expect(planVideoUrl("https://weixin.qq.com/sph/AZ2P2wcwEX").platform).toBe("视频号");
    expect(planVideoUrl("file:///tmp/a.mp4").ok).toBe(false);
  });

  it("splits subtitles into beats and reads mp4 duration", () => {
    const cues = parseSrt("1\n00:00:01,000 --> 00:00:02,000\n卖煎饼的\n\n2\n00:00:04,500 --> 00:00:05,000\n就是管饱\n");
    expect(cues).toHaveLength(2);
    expect(structureNotes(cues)).toContain("卖煎饼的");
    expect(structureNotes(cues).split("\n")).toHaveLength(2);
    const buf = Buffer.alloc(28);
    buf.write("mvhd", 0);
    buf.writeUInt32BE(1000, 16);
    buf.writeUInt32BE(12500, 20);
    expect(mp4DurationSeconds(buf)).toBe(12.5);
  });

  it("does not invent a hot list from a short or empty page", () => {
    expect(parseBaiduHot("<html>没有热榜</html>")).toEqual([]);
    expect(parseZhihuHot({ data: [{ target: { title: "一条标题" } }] })).toEqual(["一条标题"]);
    expect(parseZhihuHot({})).toEqual([]);
  });

  it("parses model json and keeps the raw text when parsing fails", () => {
    const parsed = parseModelJson("```json\n{\"warnings\":[\"缺数字\"],\"pieces\":[{\"accountId\":\"douyin-35xiaoju\",\"script\":\"短句\"}]}\n```");
    expect(parsed.parsed).toBe(true);
    expect(parsed.pieces[0].script).toBe("短句");
    expect(parseModelJson("不是 json").parsed).toBe(false);
  });
});

describe("model profiles", () => {
  it("stores several keys locally, masks them, and can switch the active one", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jingan-"));
    const store = new DeskStore(dir);
    const first = store.upsertProfile({
      name: "日常",
      provider: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      apiKey: "unit-test-secret-alpha",
    });
    const second = store.upsertProfile({
      name: "备用",
      provider: "dashscope",
      endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "qwen-plus",
      apiKey: "unit-test-secret-beta",
    });
    store.setActiveProfile(second.id);
    expect(store.activeProfileId()).toBe(second.id);
    const listed = store.listProfiles();
    expect(listed).toHaveLength(2);
    expect(JSON.stringify(listed)).not.toContain("unit-test-secret-alpha");
    expect(JSON.stringify(listed)).not.toContain("unit-test-secret-beta");
    expect(listed[0].keyHint).toBe("••••••••lpha");
    expect(listed[0].hasKey).toBe(true);
    expect(listed[0]).not.toHaveProperty("apiKey");
    const kept = store.upsertProfile({
      id: first.id,
      name: "日常改名",
      provider: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      apiKey: "",
    });
    expect(store.getProfileSecret(first.id)?.apiKey).toBe("unit-test-secret-alpha");
    expect(JSON.stringify(kept)).not.toContain("unit-test-secret-alpha");
    store.upsertProfile({
      id: first.id,
      name: "日常改名",
      provider: "deepseek",
      endpoint: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      clearKey: true,
    });
    expect(store.getProfileSecret(first.id)?.apiKey).toBe("");
    expect(store.listProfiles().find((item) => item.id === first.id)?.hasKey).toBe(false);
    const onDisk = fs.readFileSync(path.join(dir, "settings.json"), "utf8");
    expect(onDisk).toContain("unit-test-secret-beta");
    expect(onDisk).not.toContain("unit-test-secret-alpha");
  });

  it("masks short secrets completely and redacts errors", () => {
    expect(maskSecret("short")).toBe("••••••••");
    expect(maskSecret("")).toBe("");
    expect(toPublicProfile({
      id: "1",
      name: "n",
      provider: "custom",
      endpoint: "https://example.com/v1",
      model: "m",
      apiKey: "abcdefghij",
      hasKey: true,
      keyHint: "should-not-leak",
    }).keyHint).toBe("••••••••ghij");
    expect(redactSecrets("failed with abcdefghij", ["abcdefghij"])).not.toContain("abcdefghij");
    expect(profileReady({ endpoint: "https://api.example.com/v1", model: "m", apiKey: "" })).toMatch(/密钥/);
    expect(profileReady({ endpoint: "http://127.0.0.1:11434/v1", model: "qwen2.5", apiKey: "" })).toBeNull();
  });
});

describe("skills bundle", () => {
  it("ships the two builtin files and only MIT github skills that exist on disk", async () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(root, "resources/skills/catalog.json"), "utf8")) as {
      skills: { origin: string; license: string; sourceUrl: string; stars: number | null; file: string }[];
    };
    const builtin = catalog.skills.filter((skill) => skill.origin === "builtin");
    expect(builtin.map((skill) => skill.file).sort()).toEqual(["builtin/benchmark-v2.md", "builtin/huabingshi.md"]);
    for (const skill of catalog.skills) {
      expect(fs.existsSync(path.join(root, "resources/skills", skill.file))).toBe(true);
      if (skill.origin === "github") {
        expect(skill.license).toBe("MIT");
        expect(skill.sourceUrl.startsWith("https://github.com/")).toBe(true);
        expect(typeof skill.stars).toBe("number");
        expect(skill.stars).toBeGreaterThan(0);
      }
    }
    const docx = fs.readFileSync(path.join(root, "test/fixtures/note.docx"));
    await expect(extractSkillText("note.docx", docx)).resolves.toContain("房租先问清楚");
    await expect(extractSkillText("note.md", Buffer.from("# 标题\n正文"))).resolves.toContain("正文");
    await expect(extractSkillText("note.pdf", Buffer.from("x"))).rejects.toThrow(/Markdown/);
  });
});

describe("shipped text", () => {
  it("does not include excluded copyrighted essays, scrapers, or live secrets", () => {
    const files = walk(path.join(root, "resources")).concat(walk(path.join(root, "shared")), walk(path.join(root, "electron")), walk(path.join(root, "src")));
    const banned = [
      "Putting ideas into words is a severe test",
      "apify/instagram-reel-scraper",
      "create a list of 20 aphorisms, from real people",
    ];
    for (const file of files) {
      if (!/\.(md|ts|tsx|json|txt)$/.test(file)) continue;
      const text = fs.readFileSync(file, "utf8");
      for (const phrase of banned) expect(text, file).not.toContain(phrase);
      expect(text, file).not.toMatch(/sk-[A-Za-z0-9]{20,}/);
    }
    expect(fs.existsSync(path.join(root, "resources/skills/github/fabric/write_micro_essay"))).toBe(false);
  });
});

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
