// 表情與角色的對應規則（spec brand-design-system「Character and face components」）。畫圖在 components/character.tsx。
/** 前四種代表狀態；wow（快到了）、smug（還有幾件）、calm（登入頁）只是裝飾。 */
export type Mood = "happy" | "laugh" | "worry" | "sleep" | "wow" | "smug" | "calm";
export type Shape = "jelly" | "dome" | "cloud" | "pear" | "burst" | "bunny" | "tri" | "stick" | "egg";
export type Tone = "orange" | "amber" | "blue" | "indigo";

const CHARACTERS: Record<string, { shape: Shape; tone: Tone }> = {
  傑哥: { shape: "jelly", tone: "orange" },
  柏文: { shape: "dome", tone: "blue" },
  巧達: { shape: "cloud", tone: "amber" },
  芭樂: { shape: "pear", tone: "indigo" },
  又又: { shape: "burst", tone: "orange" },
  兔子: { shape: "bunny", tone: "blue" },
  大弋: { shape: "tri", tone: "amber" },
  竹節蟲: { shape: "stick", tone: "indigo" },
};

/** 八位成員各有固定角色；沒有對應成員名稱的帳號用預設的蛋。 */
export const characterOf = (memberName: string | null | undefined): { shape: Shape; tone: Tone } =>
  (memberName && Object.hasOwn(CHARACTERS, memberName) ? CHARACTERS[memberName] : null) ?? { shape: "egg", tone: "amber" };

/** 有逾期或缺漏 → 擔心；全部做完 → 大笑；本來就沒有東西 → 睡覺；其他 → 微笑。 */
export function moodOf({ overdue = 0, open, done = 0 }: { overdue?: number; open: number; done?: number }): Mood {
  if (overdue > 0) return "worry";
  if (open > 0) return "happy";
  return done > 0 ? "laugh" : "sleep";
}
