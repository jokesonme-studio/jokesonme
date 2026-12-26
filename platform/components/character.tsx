// 表情與角色（spec brand-design-system「Character and face components」）：內嵌 SVG，純裝飾，讀屏軟體略過；狀態一定另外用文字寫出來。
// 哪位成員是哪個角色、什麼狀態是什麼表情，規則在 lib/characters.ts。
import { characterOf, type Mood, type Shape, type Tone } from "@/lib/characters";

const EYES = {
  open: <><rect x="8" y="3" width="6" height="10" rx="3"/><rect x="26" y="3" width="6" height="10" rx="3"/></>,
  arc: <><path d="M6 11Q11 3 16 11M24 11Q29 3 34 11" className="ln"/></>,
  shut: <><path d="M6 6Q11 13 16 6M24 6Q29 13 34 6" className="ln"/></>,
  sad: <><rect x="8" y="4" width="6" height="9" rx="3" transform="rotate(24 11 8)"/><rect x="26" y="4" width="6" height="9" rx="3" transform="rotate(-24 29 8)"/></>,
  smug: <><rect x="6" y="7" width="11" height="5" rx="2.5"/><rect x="26" y="3" width="6" height="10" rx="3"/></>,
  slit: <path d="M14 0L8 14M32 0L26 14" className="ln thin"/>,
};
const MOUTHS = {
  smile: <path d="M14 19Q20 26 26 19" className="ln"/>,
  big: <path d="M11 18H29Q29 32 20 32T11 18Z"/>,
  o: <circle cx="20" cy="23" r="4.5" className="ln"/>,
  frown: <path d="M14 25Q20 18 26 24" className="ln"/>,
  flat: <path d="M14 22L26 20" className="ln"/>,
  curl: <path d="M10 19Q20 32 30 19" className="ln thin"/>,
};
const MOODS: Record<Mood, [keyof typeof EYES, keyof typeof MOUTHS]> = { happy: ["open", "smile"], laugh: ["arc", "big"], worry: ["sad", "frown"], sleep: ["shut", "o"], wow: ["open", "o"], smug: ["smug", "flat"], calm: ["slit", "curl"] };

// 又又的波浪圓：半徑隨角度起伏九次
const BURST = `${Array.from({ length: 91 }, (_, i) => {
  const t = (i / 90) * Math.PI * 2, r = 42 + 5 * Math.cos(t * 9);
  return `${i ? "L" : "M"}${(50 + r * Math.sin(t)).toFixed(1)} ${(50 - r * Math.cos(t)).toFixed(1)}`;
}).join("")}Z`;

/** 外形、臉的左上角 x／y、臉的縮放 */
const SHAPES: Record<Shape, [d: string, x: number, y: number, scale: number]> = {
  jelly: ["M50 6C24 6 10 26 10 52V86C10 97 21 98 25 90 29 98 38 98 42 90 46 98 54 98 58 90 62 98 71 98 75 90 79 98 90 97 90 86V52C90 26 76 6 50 6Z", 27, 34, 1.15],
  dome: ["M8 98V52C8 26 26 6 50 6S92 26 92 52V98Z", 27, 34, 1.15],
  pear: ["M50 5C36 5 32 17 32 28 32 41 11 45 11 69 11 87 28 97 50 97S89 87 89 69C89 45 68 41 68 28 68 17 64 5 50 5Z", 28, 48, 1.1],
  cloud: ["M28 92C12 92 3 78 8 64 1 48 13 35 25 36 27 14 46 5 60 13 76 9 87 24 83 39 99 45 99 65 88 72 88 88 74 94 65 89 55 98 38 98 28 92Z", 28, 38, 1.1],
  tri: ["M40 14C45 4 55 4 60 14L95 78C100 89 93 96 83 96H17C7 96 0 89 5 78Z", 28, 50, 1.1],
  burst: [BURST, 28, 32, 1.1],
  bunny: ["M24 46C14 26 14 4 26 4 37 4 40 20 43 34 46 33 54 33 57 34 60 20 63 4 74 4 86 4 86 26 76 46 86 52 92 62 92 72 92 88 74 97 50 97S8 88 8 72C8 62 14 52 24 46Z", 28, 52, 1.1],
  stick: ["M50 3C67 3 76 14 76 28V74C76 88 67 97 50 97S24 88 24 74V28C24 14 33 3 50 3Z", 30, 26, 1],
  egg: ["M50 5C72 5 90 34 90 60 90 83 72 96 50 96S10 83 10 60C10 34 28 5 50 5Z", 28, 40, 1.1],
};

export function FaceParts({ mood }: { mood: Mood }) {
  const [eyes, mouth] = MOODS[mood];
  return <><g className="eyes">{EYES[eyes]}</g>{MOUTHS[mouth]}</>;
}

export function Face({ mood = "happy" }: { mood?: Mood }) {
  return <svg className="face" viewBox="0 0 40 34" aria-hidden="true"><FaceParts mood={mood} /></svg>;
}

/** 指定外形與顏色的角色：探頭的配角、記一筆按鈕、提示訊息用。 */
export function Figure({ shape, tone, mood = "happy" }: { shape: Shape; tone: Tone; mood?: Mood }) {
  const [d, x, y, scale] = SHAPES[shape];
  return (
    <svg className={`char c-${tone}`} viewBox="0 0 100 100" aria-hidden="true">
      <path className="char-body" d={d} />
      <g transform={`translate(${x} ${y}) scale(${scale})`}><FaceParts mood={mood} /></g>
    </svg>
  );
}

export function Character({ member, mood }: { member: string | null | undefined; mood?: Mood }) {
  return <Figure {...characterOf(member)} mood={mood} />;
}
