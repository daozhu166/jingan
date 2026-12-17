import type { Account } from "./types";

export const CHINESE_PLATFORMS = new Set(["抖音", "视频号", "小红书"]);

export const PLATFORM_OPTIONS = ["抖音", "视频号", "小红书", "X", "LinkedIn", "Facebook", "YouTube", "Instagram", "TikTok", "其他"];

export const COUNTRY_OPTIONS = [
  "中国",
  "美国",
  "英国",
  "加拿大",
  "澳大利亚",
  "新加坡",
  "马来西亚",
  "印度尼西亚",
  "泰国",
  "越南",
  "日本",
  "韩国",
  "法国",
  "德国",
  "西班牙",
  "墨西哥",
  "阿联酋",
  "沙特阿拉伯",
  "其他",
];

export const LANGUAGE_OPTIONS: { id: string; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "英语" },
  { id: "ja", label: "日语" },
  { id: "ko", label: "韩语" },
  { id: "es", label: "西班牙语" },
  { id: "fr", label: "法语" },
  { id: "de", label: "德语" },
  { id: "ar", label: "阿拉伯语" },
  { id: "th", label: "泰语" },
  { id: "vi", label: "越南语" },
  { id: "ms", label: "马来语" },
  { id: "id", label: "印尼语" },
];

export function languageLabel(code: string): string {
  return LANGUAGE_OPTIONS.find((item) => item.id === code)?.label ?? code;
}

export function defaultLanguageForCountry(country: string): string {
  switch (country) {
    case "中国":
      return "zh";
    case "日本":
      return "ja";
    case "韩国":
      return "ko";
    case "泰国":
      return "th";
    case "越南":
      return "vi";
    case "马来西亚":
      return "ms";
    case "印度尼西亚":
      return "id";
    case "西班牙":
    case "墨西哥":
      return "es";
    case "法国":
      return "fr";
    case "德国":
      return "de";
    case "阿联酋":
    case "沙特阿拉伯":
      return "ar";
    default:
      return "en";
  }
}

export function outputLanguage(account: Account): { code: string; directive: string } {
  if (CHINESE_PLATFORMS.has(account.platform)) {
    return {
      code: "zh",
      directive: "输出语言：中文。这是中文平台，必须用中文写。",
    };
  }
  const code = (account.language || defaultLanguageForCountry(account.country)).trim() || "en";
  if (code === "zh") {
    return { code: "zh", directive: "输出语言：中文。这是这个账号自己设定的语言。" };
  }
  const label = languageLabel(code);
  const market = account.country || "该账号所在市场";
  return {
    code,
    directive: `输出语言：${label}。面向${market}的读者。按当地人会发布的文字来写，不要逐句硬译。事实、数字、专有名词保持不变，不要新增材料里没有的数字、引言或案例。`,
  };
}

export function createEmptyAccount(): Account {
  return {
    id: "",
    platform: "其他",
    name: "",
    handle: "",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "",
  };
}

export const PRESET_ACCOUNTS: Account[] = [
  {
    id: "douyin-35xiaoju",
    platform: "抖音",
    name: "35xiaoju",
    handle: "35xiaoju",
    country: "中国",
    language: "zh",
    enabled: true,
    optional: false,
    notes: "主号，用来立人设和亲历内容。不要在成稿里主动报粉丝数。",
  },
  {
    id: "channels-daozhu",
    platform: "视频号",
    name: "岛主汉堡研究局",
    handle: "岛主汉堡研究局",
    country: "中国",
    language: "zh",
    enabled: true,
    optional: false,
    notes: "适合转发、直播和连麦。标题把事情说完整。",
  },
  {
    id: "xiaohongshu",
    platform: "小红书",
    name: "小红书",
    handle: "",
    country: "中国",
    language: "zh",
    enabled: true,
    optional: false,
    notes: "收藏型：案例、账本、方法。标题里写具体信息。",
  },
  {
    id: "x-mzk188",
    platform: "X",
    name: "mzk188",
    handle: "@mzk188",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "海外读者。可以是一条，或几条短线程。",
  },
  {
    id: "linkedin",
    platform: "LinkedIn",
    name: "LinkedIn",
    handle: "",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "专业语气，少用表情符号。",
  },
  {
    id: "facebook",
    platform: "Facebook",
    name: "Facebook",
    handle: "",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "写一段能被转发的话，并写出视频里要说的内容。",
  },
  {
    id: "youtube",
    platform: "YouTube",
    name: "YouTube",
    handle: "",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "要标题、说明和脚本。不要只把竖屏口播原样搬过去。",
  },
  {
    id: "instagram",
    platform: "Instagram",
    name: "Instagram",
    handle: "",
    country: "美国",
    language: "en",
    enabled: true,
    optional: false,
    notes: "封面短句、口播和配文分开写。",
  },
  {
    id: "tiktok",
    platform: "TikTok",
    name: "TikTok",
    handle: "",
    country: "美国",
    language: "en",
    enabled: false,
    optional: true,
    notes: "截至 2026 年 11 月还没开始做。需要时再启用。",
  },
];

export const DEFAULT_ACCOUNT_IDS = ["douyin-35xiaoju", "channels-daozhu"];

export function groupAccountsByLanguage(accounts: Account[]): Account[][] {
  const order: string[] = [];
  const groups = new Map<string, Account[]>();
  for (const account of accounts) {
    const code = outputLanguage(account).code;
    if (!groups.has(code)) {
      groups.set(code, []);
      order.push(code);
    }
    groups.get(code)?.push(account);
  }
  return order.map((code) => groups.get(code) ?? []);
}
