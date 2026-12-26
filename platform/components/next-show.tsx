// 「下一場」橘色泡泡（首頁與演出頁共用）：名稱、倒數、日期與待辦。待辦有逾期時表情是擔心，同時用文字寫出件數。
import Bubble from "@/components/bubble";
import { Face } from "@/components/character";
import { IconChevron } from "@/components/icons";
import { moodOf } from "@/lib/characters";
import { formatMonthDay } from "@/lib/dates";
import { daysBetween, seriesOf, SHOW_TYPE_LABEL, type Show } from "@/lib/shows";

export default function NextShow({ show, today, todos, notes }: {
  show: Show; today: string; todos: ReadonlyArray<{ doneAt: string | null; dueDate: string | null; show: { id: string } | null }>; notes?: number;
}) {
  const mine = todos.filter((t) => t.show?.id === show.id);
  const open = mine.filter((t) => !t.doneAt);
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
  const days = daysBetween(today, show.performanceDate!);
  return (
    <Bubble href={`/shows/${show.id}`} className="hero">
      <div className="hero-top"><span>下一場・{seriesOf(show)}・{SHOW_TYPE_LABEL[show.type]}</span><IconChevron className="chev" /></div>
      <div className="hero-title">{show.name}</div>
      <div className="hero-mid">
        {days > 0 ? <div className="hero-count"><b>{days}</b>天後</div> : <div className="hero-count word"><b>就是今天</b></div>}
        <Face mood={moodOf({ overdue, open: open.length, done: mine.length - open.length })} />
      </div>
      <div className="hero-stats">
        <span>{formatMonthDay(show.performanceDate!)}</span>
        <span>待辦還有 {open.length} 件</span>
        {overdue ? <span>逾期 {overdue} 件</span> : null}
        {notes === undefined ? null : <span>筆記 {notes} 則</span>}
      </div>
    </Bubble>
  );
}
