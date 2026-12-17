import { outputLanguage } from "./accounts";
import { styleById } from "./styles";
import type { Account, Piece } from "./types";

export function buildDemoResult(input: {
  accounts: Account[];
  styleId: string;
  title: string;
  material: string;
}): { pieces: Piece[]; warnings: string[] } {
  const fact = input.material.trim() || "（材料是空的）";
  const style = styleById(input.styleId);
  const drama = input.styleId === "drama";
  const pieces = input.accounts.map((account) => {
    const language = outputLanguage(account);
    return {
      accountId: account.id,
      title: input.title.trim(),
      coverLine: "",
      hook: "",
      script: demoScript(language.code, drama, fact),
      caption: "演示模式，没有调用模型。",
      hashtags: [],
      pinnedComment: "",
      shotNotes: style.name,
      sourcedFacts: [fact],
      omittedBecauseUnverified: ["演示模式不补充材料里没有的数字、引言或案例。"],
    };
  });
  return {
    pieces,
    warnings: [
      "演示模式，没有调用模型，密钥没有被发送。",
      "成稿只保留材料原句，并按账号语言换成当地说法。没有新增数字。",
    ],
  };
}

function demoScript(code: string, drama: boolean, fact: string): string {
  if (code === "zh") {
    if (drama) {
      return [
        "场景：材料里提到的地方",
        "人物：老板、对方",
        "△ 先把一件能摸到的东西放到桌上",
        `老板：${fact}`,
        "对方：这句话先不往大了说。",
        "老板：空话放下。今天能核对的，只有上面这一句。",
      ].join("\n");
    }
    return `${fact}\n这句之外，演示模式不补数字，也不补案例。`;
  }
  if (code === "en") {
    if (drama) {
      return [
        "Scene: the place named in the notes",
        "Characters: owner, the other person",
        "△ Put something you can hold on the table before any slogan",
        `Owner: The only fact in the notes is this: ${fact}`,
        "Other: Don't make that bigger than it is.",
        "Owner: Leave the empty line. Today we can check that one sentence, and nothing past it.",
      ].join("\n");
    }
    return `Fact: ${fact}\nThis prototype keeps that sentence and adds no numbers.`;
  }
  const lead = drama ? "Scene / 场景\nCharacters / 人物\n△ A real object first\n" : "";
  return `${lead}Language: ${code}\nFact kept as written: ${fact}\nNo number was added.`;
}
