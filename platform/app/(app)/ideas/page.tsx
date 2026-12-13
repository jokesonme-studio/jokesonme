// 最後更新：2026-12-14 06:08（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：防呆無效 show 參數不帶入輸入框預設場次，並讓 cat=未分演出 篩選在樂觀更新時正確比對。
import Link from "next/link";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import { filterNotes, groupShowOptions, ideasHref, matchingShowIds, NO_SHOW, noteFilterLabel, noteFilterOptions, parseNoteFilter, type IdeasView } from "@/lib/note-filter";
import { listPerformances, pickableShows, toPickerData } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";
import { todayInTaipei } from "@/lib/dates";
import { displayName } from "@/lib/auth/users";
import TopBar from "@/components/top-bar";
import IdeaList from "@/components/idea-list";
import NoteShowModal from "@/components/note-show-modal";

// 筆記分頁（spec idea-library「Idea library page」；資料表與路徑仍叫 ideas）：全部（預設）｜演出場次｜未分演出｜已封存。
// 「演出場次」開彈跳視窗（網址 pick=shows），選了之後條件放在網址 show／cat（spec idea-library「Filter notes by category or show」）。
// 已封存分頁也能選場次（v=archived&show=…）；未分演出沒有場次可篩，在那裡開視窗、選了會回到「全部」。
export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const sp = await searchParams;
  const mode: IdeasView = sp.v === "inbox" ? "inbox" : sp.v === "archived" ? "archived" : "all";
  const me = await requirePage("ideas", "/ideas");
  const actor = `user:${me.id}` as const;
  const [active, archived, shows, users] = await Promise.all([
    listIdeas(actor, {}),
    mode === "archived" ? listIdeas(actor, { archived: true }) : Promise.resolve([]),
    listPerformances(actor),
    listUsers(actor),
  ]);
  const names = nameMap(users);
  const showNames = new Map(shows.map((s) => [s.id, s.name]));
  const showsById = new Map(shows.map((s) => [s.id, s]));
  const inbox = active.filter((i) => !i.showId);
  const viewList = mode === "inbox" ? inbox : mode === "all" ? active : archived;

  const filter = mode === "inbox" ? null : parseNoteFilter({ cat: sp.cat, show: sp.show });
  const list = filterNotes(viewList, filter, showsById);
  const label = noteFilterLabel(filter, showNames);
  // 「演出場次」視窗：已封存列封存筆記的場次，其他列未封存筆記的場次
  const pickView = mode === "archived" ? "archived" : "all";
  const pickPool = mode === "archived" ? archived : active;
  const pickOpen = sp.pick === "shows";

  const tab = (on: boolean, href: string, content: React.ReactNode, extra?: Partial<React.ComponentProps<typeof Link>>) => (
    <Link className={on ? "on" : ""} href={href} aria-current={on ? "page" : undefined} {...extra}>{content}</Link>
  );

  return (
    <main className="page">
      <TopBar me={me} title="筆記" />
      <Link href="/ideas/venue-availability" className="venue-entry-link">
        <span><b>2027 場地檔期</b><small>大廳帶狀節目訂場清單與月曆</small></span>
        <span aria-hidden="true">查看 ›</span>
      </Link>
      <nav className="seg-tabs" aria-label="篩選筆記">
        {tab(mode === "all" && !filter, ideasHref(), <>全部 <span className="count">{active.length}</span></>)}
        {tab(
          !!filter,
          ideasHref({ view: mode, filter, pick: true }),
          "演出場次",
          { scroll: false, "aria-haspopup": "dialog", "aria-label": label ? `演出場次，目前：${label}（點了換場次）` : "演出場次（點了選場次）" },
        )}
        {tab(mode === "inbox", ideasHref({ view: "inbox" }), <>未分演出 <span className="count">{inbox.length}</span></>)}
        {tab(mode === "archived", ideasHref({ view: "archived" }), "已封存")}
      </nav>
      {filter && label ? (
        // 選了場次或類別：分頁下方另起一行，用橘色底完整寫出正在看哪一場（名稱太長就換行，不截斷）
        <div className="note-filter-bar" role="status">
          <p>
            {mode === "archived" ? "已封存・" : ""}
            <b>{label}</b>
            {filter.kind === "category" ? "（這類全部）" : ""}的筆記
          </p>
          <span className="note-filter-actions">
            <Link href={ideasHref({ view: mode, filter, pick: true })} scroll={false}>換場次</Link>
            <Link href={ideasHref({ view: mode })}>清除</Link>
          </span>
        </div>
      ) : null}
      <div className="content">
        <IdeaList
          key={`${mode}-${filter ? JSON.stringify(filter) : ""}`}
          ideas={list.map((i) => ({
            id: i.id, text: i.text, author: names.get(i.authorUserId ?? "") ?? "成員", when: i.source?.sentAt ?? i.createdAt,
            showId: i.showId, showName: i.showId ? (showNames.get(i.showId) ?? null) : null, viaLine: !!i.source,
          }))}
          picker={toPickerData(pickableShows(shows, todayInTaipei()))}
          mode={mode}
          contextShowId={null}
          composer={mode !== "archived"}
          me={displayName(me)}
          filterShowIds={matchingShowIds(filter, shows)}
          filterMatchesNoShow={filter?.kind === "category" && filter.category === NO_SHOW}
          composerShowId={filter?.kind === "show" && showsById.has(filter.showId) ? filter.showId : null}
          emptyText={
            filter ? <>沒有符合「{label}」的筆記。<br /><Link href={ideasHref({ view: mode })}>清除，看全部筆記</Link></>
            : mode === "archived" ? "沒有封存的筆記" : <>還沒有筆記。<br />在上面直接寫，或在群組打「/筆記 內容」。</>
          }
        />
      </div>
      {pickOpen ? (
        <NoteShowModal
          groups={groupShowOptions(noteFilterOptions(pickPool, shows).shows)}
          filter={filter}
          view={pickView}
          total={pickPool.length}
          closeHref={ideasHref({ view: mode, filter })}
        />
      ) : null}
    </main>
  );
}
