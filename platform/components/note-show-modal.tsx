// 最後更新：2026-12-14 08:45（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第三輪：此檔已無任何地方引用（死檔，待柏文決定是否刪除）；改成自帶型別與網址組法，不依賴 note-filter 的新型別。
// spec idea-library「Filter notes by category or show」。伺服器元件：開關與選項都是網址（pick=shows、show、cat），
// 不靠 hydration 也能開、能選、能關；Esc 與焦點由 DialogEscape 補上，背景不捲動用 CSS（globals.css .show-modal）。
import Link from "next/link";
import { IconClose } from "@/components/icons";
import DialogEscape from "@/components/dialog-escape";
import { formatMonthDay } from "@/lib/dates";

// 自帶的最小型別（第三輪 note-filter 改版後不再共用）。
type ShowGroup = { category: string; count: number; shows: { id: string; name: string; performanceDate: string | null; count: number }[] };
type NoteFilter = { kind: "category"; category: string } | { kind: "show"; showId: string };
function ideasHref(o: { view: "all" | "archived"; filter?: NoteFilter }): string {
  const q = new URLSearchParams();
  if (o.filter?.kind === "show") q.set("show", o.filter.showId);
  else if (o.filter?.kind === "category") q.set("cat", o.filter.category);
  if (o.view === "archived") q.set("archived", "1");
  const s = q.toString();
  return s ? `/ideas?${s}` : "/ideas";
}

export default function NoteShowModal(props: {
  groups: ShowGroup[];
  filter: NoteFilter | null;
  /** 選了之後去哪個分頁：已封存維持已封存，其他回到「全部」 */
  view: "all" | "archived";
  /** 這個分頁（不分場次）有幾則 */
  total: number;
  closeHref: string;
}) {
  const { filter, view } = props;
  const row = (href: string, on: boolean, name: string, meta: string) => (
    <Link key={href} href={href} replace className={`pick-row${on ? " on" : ""}`} aria-current={on ? "true" : undefined}>
      <span>{name}</span>
      <em>{meta}</em>
    </Link>
  );
  return (
    <div className="sheet-backdrop">
      <Link href={props.closeHref} replace scroll={false} className="sheet-dismiss" aria-label="關閉" tabIndex={-1} />
      <div className="sheet show-modal" id="show-modal" role="dialog" aria-modal="true" aria-labelledby="show-modal-title" tabIndex={-1}>
        <div className="sheet-head">
          <h2 id="show-modal-title">{view === "archived" ? "已封存的筆記：選演出場次" : "選演出場次"}</h2>
          <Link href={props.closeHref} replace scroll={false} className="icon-btn" aria-label="關閉"><IconClose /></Link>
        </div>
        <div className="pick-more">
          {row(ideasHref({ view }), !filter, view === "archived" ? "看全部封存的筆記" : "看全部筆記", `${props.total} 則`)}
        </div>
        {props.groups.length === 0 ? (
          <p className="empty">這裡的筆記都還沒放到任何一場。</p>
        ) : (
          props.groups.map((g) => (
            <section key={g.category} aria-label={g.category}>
              <h3>{g.category}</h3>
              <div className="pick-more">
                {row(
                  ideasHref({ view, filter: { kind: "category", category: g.category } }),
                  filter?.kind === "category" && filter.category === g.category,
                  "這類全部",
                  `${g.count} 則`,
                )}
                {g.shows.map((s) =>
                  row(
                    ideasHref({ view, filter: { kind: "show", showId: s.id } }),
                    filter?.kind === "show" && filter.showId === s.id,
                    s.name,
                    `${s.performanceDate ? `${formatMonthDay(s.performanceDate)}・` : ""}${s.count} 則`,
                  ),
                )}
              </div>
            </section>
          ))
        )}
      </div>
      <DialogEscape closeHref={props.closeHref} dialogId="show-modal" />
    </div>
  );
}
