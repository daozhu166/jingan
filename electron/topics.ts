import { parseBaiduHot, parseZhihuHot } from "../shared/parse";
import type { HotItem } from "../shared/types";

export async function refreshPublicTopics(): Promise<{ items: HotItem[]; note: string | null; error: string | null }> {
  const errors: string[] = [];
  try {
    const response = await fetch("https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=20&desktop=true", {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) errors.push(`知乎热榜返回 ${response.status}`);
    else {
      const titles = parseZhihuHot(await response.json());
      if (titles.length >= 5) {
        return {
          items: titles.map((title) => ({ title, source: "知乎热榜" })),
          note: "来自知乎公开热榜接口，只代表抓取当时的页面，不是完整热榜。",
          error: null,
        };
      }
      errors.push("知乎热榜没有解析出标题");
    }
  } catch {
    errors.push("知乎热榜没有连上");
  }
  try {
    const response = await fetch("https://top.baidu.com/board?tab=realtime", {
      headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) errors.push(`百度热榜返回 ${response.status}`);
    else {
      const titles = parseBaiduHot(await response.text());
      if (titles.length >= 5) {
        return {
          items: titles.map((title) => ({ title, source: "百度热榜" })),
          note: "来自百度公开热榜页面，只代表抓取当时能解析到的标题。",
          error: null,
        };
      }
      errors.push("百度热榜页面没有解析出标题");
    }
  } catch {
    errors.push("百度热榜没有连上");
  }
  return {
    items: [],
    note: null,
    error: `公开热榜这次没有拿到：${errors.join("；")}。下面仍用你自己粘贴的热点，应用不会编一份热榜。`,
  };
}
