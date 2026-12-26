"use client";
// 首頁「輪到你」（spec home-dashboard「My turn list」）：待辦直接打勾；核准、驗收只連過去，不在這裡完成。
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toggleDone } from "@/app/(app)/todos/actions";
import Bubble from "@/components/bubble";
import { Face } from "@/components/character";
import { TURN_ROWS, type TurnItem } from "@/lib/home";
import { formatDueStatus } from "@/lib/dates";

export default function TurnList({ items, today }: { items: TurnItem[]; today: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [done, tick] = useOptimistic<readonly string[], string>([], (ids, id) => [...ids, id]);
  const [error, setError] = useState(false);
  const late = items.filter((i) => i.kind === "todo" && i.overdue && !done.includes(i.id)).length;
  const left = items.length - done.length;
  const finish = (id: string) => {
    setError(false);
    start(async () => {
      tick(id);
      try {
        const fd = new FormData();
        fd.set("id", id);
        fd.set("done", "0");
        await toggleDone(fd);
        router.refresh();
      } catch {
        setError(true);
      }
    });
  };
  return (
    <Bubble tone="blue" className="turn">
      <div className="tile-head">
        <div>
          <h2>{left ? `輪到你的有 ${left} 件` : "都做完了，去寫段子"}</h2>
          {late ? <p className="dim">有 {late} 件晚了，先處理它</p> : null}
        </div>
        <Face mood={!left ? "laugh" : late ? "worry" : "smug"} />
      </div>
      {error ? <div className="notice" role="alert">沒有存成功，請再試一次</div> : null}
      {items.length ? (
        <ul className="rows">
          {items.slice(0, TURN_ROWS).map((i) => i.kind === "todo" ? (
            <li key={i.key} className={done.includes(i.id) ? "done" : undefined}>
              <button type="button" className="check" aria-label={`完成「${i.title}」`} disabled={done.includes(i.id)} onClick={() => finish(i.id)}><i><Face mood="laugh" /></i></button>
              <Link className="row-main" href={`/todos?t=${i.id}`}>
                <b>{i.title}</b>
                <small>{[i.source, i.dueDate ? formatDueStatus(i.dueDate, today, false) : null].filter(Boolean).join("・") || "沒有截止日"}</small>
              </Link>
            </li>
          ) : (
            <li key={i.key}>
              <span className={`tag${i.kind === "money" ? " amber" : ""}`}>{i.kind === "money" ? "錢" : "開發"}</span>
              <span className="row-main"><b>{i.title}</b><small>{i.source}</small></span>
              <Link className="btn btn-white btn-sm" href={i.href} aria-label={`${i.action}：${i.title}`}>{i.action}</Link>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="turn-foot"><Link className="btn btn-white btn-sm" href="/todos?f=all">{items.length > TURN_ROWS ? `還有 ${items.length - TURN_ROWS} 件，看全部待辦` : "看全團的待辦"}</Link></div>
    </Bubble>
  );
}
