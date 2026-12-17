export type Exclusion = {
  name: string;
  url: string;
  stars: number | null;
  starsCheckedOn: string;
  license: string;
  whyNot: string;
};

export const EXCLUSIONS: Exclusion[] = [
  {
    name: "anthropics/skills",
    url: "https://github.com/anthropics/skills",
    stars: 208488,
    starsCheckedOn: "2026-12-16",
    license: "GitHub API 没有给出仓库级 SPDX 许可证。README 写明其中许多技能（含文档技能）是 Apache-2.0。",
    whyNot: "这是星数很高的技能仓库，但内容是文档、设计和工程流程，不是短视频文案、钩子、改写或翻译。正文没有打进应用。",
  },
  {
    name: "Fabric / write_micro_essay",
    url: "https://github.com/danielmiessler/Fabric/blob/main/data/patterns/write_micro_essay/system.md",
    stars: 44943,
    starsCheckedOn: "2026-12-16",
    license: "仓库为 MIT，但该文件后半是他人文章的大段原文。",
    whyNot: "文件里嵌了 Paul Graham 文章的大段原文。只打包写法、不打包别人的文章，所以整份没有收入。",
  },
  {
    name: "Fabric / create_aphorisms",
    url: "https://github.com/danielmiessler/Fabric/blob/main/data/patterns/create_aphorisms/system.md",
    stars: 44943,
    starsCheckedOn: "2026-12-16",
    license: "MIT",
    whyNot: "它要求列出真人说过的格言并署名。这和「不要编引言」冲突，所以没有收入。",
  },
  {
    name: "Fabric / tweet",
    url: "https://github.com/danielmiessler/Fabric/blob/main/data/patterns/tweet/system.md",
    stars: 44943,
    starsCheckedOn: "2026-12-16",
    license: "MIT",
    whyNot: "这份内容是注册账号和表情符号的通用说明，不是可用的文案方法。",
  },
  {
    name: "Fabric / create_5_sentence_summary",
    url: "https://github.com/danielmiessler/Fabric/blob/main/data/patterns/create_5_sentence_summary/system.md",
    stars: 44943,
    starsCheckedOn: "2026-12-16",
    license: "MIT",
    whyNot: "它是逐级缩成几个词的练习，不负责短视频或社媒成稿。",
  },
  {
    name: "marketingskills / video",
    url: "https://github.com/coreyhaines31/marketingskills/blob/main/skills/video/SKILL.md",
    stars: 66582,
    starsCheckedOn: "2026-12-16",
    license: "MIT",
    whyNot: "这份技能讲的是视频生成工具和程序化视频，不是文案。应用不会去调用那些工具。",
  },
  {
    name: "social-media-skills / reels-scripting",
    url: "https://github.com/charlie947/social-media-skills/blob/main/skills/reels-scripting/SKILL.md",
    stars: 4954,
    starsCheckedOn: "2026-12-16",
    license: "MIT",
    whyNot: "主路径是用 Apify 下载 Instagram Reel 再交给 Gemini。本应用不绕过平台下载限制，所以没有打包这份技能。同库的钩子、帖子和排版技能已收入。",
  },
];
