// 空狀態：睡著的表情＋一句話說明。
import { Face } from "@/components/character";

export default function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty"><Face mood="sleep" /><div>{children}</div></div>;
}
