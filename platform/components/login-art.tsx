// 登入、等待核准與 LIFF 登入共用的整頁插圖：一張大笑臉、一句話、三個球。純裝飾，讀屏軟體略過。
import { FaceParts } from "@/components/character";

function Art({ w, h, desk }: { w: number; h: number; desk: boolean }) {
  const r = Math.min(w * (desk ? 0.26 : 0.43), h * 0.31), x = w / 2, y = h * (desk ? 0.45 : 0.4), R = r + (desk ? 26 : 16), k = r / 100;
  const id = desk ? "arc-desk" : "arc-phone";
  const n = (v: number) => v.toFixed(1);
  return (
    <svg className={desk ? "desk-only" : "mobile-only"} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      <path className="art-body" d={`M${n(x - r)} ${n(y)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r * 0.3)} ${n(y - r * 0.95)}L${n(desk ? x + r * 1.7 : x + r * 1.02)} ${n(y - r * 0.5)}A${n(r * 0.42)} ${n(r * 0.42)} 0 0 1 ${n(x + r * (desk ? 1.75 : 1.08))} ${n(y + r * 0.3)}C${n(x + r * 1.1)} ${n(y + r * 0.45)} ${n(x + r * 1.05)} ${n(y + r)} ${n(x)} ${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x - r)} ${n(y)}Z`} />
      <circle className="art-blue" cx={n(x + r * (desk ? 1.9 : 0.86))} cy={n(y + r * 0.92)} r={n(r * 0.22)} />
      <circle className="art-amber" cx={n(x - r * (desk ? 1.4 : 0.88))} cy={n(y + r * 0.95)} r={n(r * 0.15)} />
      <circle className="art-body" cx={n(x + r * (desk ? 1.55 : 0.5))} cy={n(y + r * 1.22)} r={n(r * 0.08)} />
      <g className="art-face" transform={`translate(${n(x - 40 * k)} ${n(y - 36 * k)}) scale(${n(2 * k)})`}><FaceParts mood="calm" /></g>
      <path id={id} fill="none" d={`M${n(x - R * 0.96)} ${n(y - R * 0.28)}A${n(R)} ${n(R)} 0 0 1 ${n(x + R * 0.96)} ${n(y - R * 0.28)}`} />
      <text className={`art-arc${desk ? " desk" : ""}`} textAnchor="middle"><textPath href={`#${id}`} startOffset="50%">今天也要好好笑</textPath></text>
    </svg>
  );
}

export default function LoginPageShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="login">
      <div className="login-art" aria-hidden="true"><Art w={1440} h={900} desk /><Art w={390} h={812} desk={false} /><span className="haha">HAHAHA</span></div>
      <div className="login-box">{children}</div>
    </main>
  );
}
