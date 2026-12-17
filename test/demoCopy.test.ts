import { PRESET_ACCOUNTS } from "../shared/accounts";
import { buildDemoResult } from "../shared/demoCopy";
import { describe, expect, it } from "vitest";

describe("prototype demo copy", () => {
  it("writes Chinese dialogue for a Chinese account and English lines for an overseas account", () => {
    const douyin = PRESET_ACCOUNTS.find((account) => account.id === "douyin-35xiaoju")!;
    const x = PRESET_ACCOUNTS.find((account) => account.id === "x-mzk188")!;
    const { pieces, warnings } = buildDemoResult({
      accounts: [douyin, x],
      styleId: "drama",
      title: "房租",
      material: "老板只想先问清房租。",
    });
    expect(warnings.join("\n")).toContain("演示模式");
    expect(warnings.join("\n")).toContain("没有调用模型");
    expect(pieces[0].script).toContain("老板：老板只想先问清房租。");
    expect(pieces[0].script).toContain("人物：老板、对方");
    expect(pieces[0].script).not.toMatch(/\d{2,}/);
    expect(pieces[1].script).toContain("Owner:");
    expect(pieces[1].script).toContain("Don't make that bigger than it is.");
    expect(pieces[1].script).toContain("老板只想先问清房租。");
    expect(pieces[1].sourcedFacts).toEqual(["老板只想先问清房租。"]);
  });
});
