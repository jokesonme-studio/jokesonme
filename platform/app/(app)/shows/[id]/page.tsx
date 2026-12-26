import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth/current";
import { listIdeas } from "@/lib/ideas";
import { daysBetween, getShow, listPerformances, pickableShows, seriesOf, SHOW_TYPE_LABEL, toPickerData } from "@/lib/shows";
import { assignableUsers, groupByShow, listTodos, listUsers, nameMap } from "@/lib/todos";
import { formatMonthDay, todayInTaipei } from "@/lib/dates";
import { reminderNoteId } from "@/lib/templates";
import { displayName } from "@/lib/auth/users";
import { listTransactions } from "@/lib/finance/data";
import { signedMoney } from "@/lib/finance/format";
import { showTitle } from "@/lib/show-name";
import { SHOW_TABS, type ShowTab } from "@/lib/show-tabs";
import { stageOf } from "@/lib/show-stage";
import { uploadStatus, videosFor } from "@/lib/youtube-schedule";
import Bubble from "@/components/bubble";
import { CaptureButton } from "@/components/capture";
import { Face } from "@/components/character";
import { IconChevron, IconChevronLeft } from "@/components/icons";
import IdeaList from "@/components/idea-list";
import ShowStages from "@/components/show-stages";
import ShowTabs from "@/components/show-tabs";
import TodoBoard from "@/components/todo-board";
import { ShowInfoButton } from "@/components/show-editor";
import UploadRow from "@/components/upload-row";

const ERROR = "財務資料讀不到，請重新整理";

// 每場演出的頁面（spec show-planning-page「Monthly planning page」）：筆記在左，準備進度、待辦、錢、影片在右；手機用切換。
export default async function ShowPlanningPage({ params, searchParams }: PageProps<"/shows/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requirePage("planning", `/shows/${id}`);
  const actor = `user:${me.id}` as const;
  const show = await getShow(actor, id);
  if (!show || show.kind !== "performance") notFound();
  const [ideas, shows, users, todos, txs] = await Promise.all([
    listIdeas(actor, { showId: id }), listPerformances(actor), listUsers(actor), listTodos(actor), listTransactions(actor).catch(() => null),
  ]);
  const today = todayInTaipei();
  const names = nameMap(users);
  const members = new Map(users.map((u) => [u.id, u.member_name]));
  const picker = toPickerData(pickableShows(shows, today));
  const showTodos = todos.filter((t) => t.show?.id === id);
  const open = showTodos.filter((t) => !t.doneAt).length;
  const done = showTodos.length - open;
  const newTodo = sp.new === "todo";
  const date = show.performanceDate;
  const days = date ? daysBetween(today, date) : null;
  const series = seriesOf(show);
  const videos = videosFor(id);
  const mine = txs?.filter((t) => t.showId === id) ?? null;
  const income = mine?.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0) ?? 0;
  const expense = mine?.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0) ?? 0;
  const tab: ShowTab = newTodo ? "todos" : (SHOW_TABS.find(([k]) => k === sp.tab)?.[0] ?? "all");
  const R = 50, C = 2 * Math.PI * R;

  return (
    <main className="page">
      <Link className="back" href="/shows"><IconChevronLeft className="chev" />所有演出</Link>
      <Bubble tone={series === "看我笑話" ? "orange" : "blue"} className="show-head">
        <div className="show-head-main">
          <div>
            <p>{series}・{SHOW_TYPE_LABEL[show.type]}{show.status === "archived" ? "・已歸檔" : ""}</p>
            <h1>{showTitle(show.name)}</h1>
            <p className="show-when">
              <span>{date ? formatMonthDay(date) : "日期未定"}{show.startTime ? ` ${show.startTime}` : ""}</span>
              {show.venue ? <span><i className="dot">・</i>{show.venue}</span> : null}
              <ShowInfoButton show={show} />
            </p>
          </div>
          {days !== null && days >= 0 && show.status !== "archived" ? <p className={`hero-count${days ? "" : " word"}`}>{days ? <><b>{days}</b>天</> : <b>今天</b>}</p> : null}
        </div>
        <ShowStages id={id} stage={stageOf(show, today)} editable={!date || date > today} />
      </Bubble>
      <ShowTabs initial={tab === "videos" && !videos.length ? "all" : tab} videos={videos.length > 0}>
        <div className="hub">
          <section className="col" data-part="notes" aria-labelledby="part-notes">
            <div className="col-head"><h2 id="part-notes">大家的點子</h2><span className="dim">{ideas.length} 則筆記</span></div>
            <IdeaList
              ideas={ideas.map((i) => ({ id: i.id, text: i.text, author: names.get(i.authorUserId ?? "") ?? (i.id === reminderNoteId(i.showId ?? "") ? "自動提醒" : "成員"), member: members.get(i.authorUserId ?? "") ?? null, mine: i.authorUserId === me.id, when: i.source?.sentAt ?? i.createdAt, showId: i.showId, showName: show.name, viaLine: !!i.source }))}
              picker={picker}
              contextShowId={id}
              me={displayName(me)}
              meMember={me.member_name}
              emptyText="還沒有人開口，你先丟一個"
            />
          </section>
          <div className="col">
            <section className="tile t-amber" data-part="todos" aria-labelledby="part-todos">
              <div className="tile-head flat">
                <div>
                  <h2 id="part-todos">準備到哪了</h2>
                  <p className="dim">{showTodos.length ? (open ? `還有 ${open} 件` : "都做完了") : "還沒列待辦"}</p>
                  <CaptureButton className="btn btn-primary btn-sm" kind="todo" showId={id}>加待辦</CaptureButton>
                </div>
                <div className="ring" role="img" aria-label={`完成 ${done} 件，共 ${showTodos.length} 件`}>
                  <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r={R} />{done ? <circle className="val" cx="60" cy="60" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - done / showTodos.length)} /> : null}</svg>
                  <b>{done}/{showTodos.length}</b>
                </div>
              </div>
            </section>
            {open || newTodo || typeof sp.t === "string" ? (
              <div className="show-todos-body" data-part="todos">
                <TodoBoard
                  key={`todos-${newTodo ? "new" : ""}`}
                  groups={groupByShow(showTodos)}
                  names={Object.fromEntries(names)}
                  members={Object.fromEntries(members)}
                  picker={picker}
                  assignable={assignableUsers(users).map((u) => ({ id: u.id, name: displayName(u) }))}
                  meId={me.id}
                  showDone={false}
                  emptyText="這場還沒有待辦。"
                  initialSelected={typeof sp.t === "string" ? sp.t : null}
                  initialNew={newTodo}
                  initialShowId={id}
                  today={today}
                />
              </div>
            ) : null}
            <section className="tile t-indigo" data-part="money" aria-labelledby="part-money">
              <div className="tile-head"><h2 id="part-money">這場的錢</h2><Face mood={!mine?.length ? "sleep" : income + expense >= 0 ? "laugh" : "worry"} /></div>
              {mine === null ? <p>{ERROR}</p> : mine.length ? (
                <dl className="show-money"><div><dt>收入</dt><dd>{signedMoney(income)}</dd></div><div><dt>花掉</dt><dd>{signedMoney(expense)}</dd></div><div><dt>淨賺</dt><dd>{signedMoney(income + expense)}</dd></div></dl>
              ) : <p>還沒有收支。開賣後，票房和每人分多少會出現在這裡。</p>}
              <div className="actions">
                <CaptureButton className="btn btn-white btn-sm" kind="money" showId={id}>記一筆</CaptureButton>
                <Link className="btn btn-clear btn-sm" href={`/finance/shows/${id}`}>看明細<IconChevron className="chev" /></Link>
              </div>
            </section>
            {videos.length ? (
              <section className="tile" data-part="videos" aria-labelledby="part-videos">
                <div className="tile-head"><h2 id="part-videos">這場的影片</h2><Link className="more" href="/youtube-schedule">上片規劃<IconChevron className="chev" /></Link></div>
                <ul className="rows">{videos.map((v) => <UploadRow key={v.date} w={v} status={uploadStatus(v, today)} />)}</ul>
              </section>
            ) : null}
          </div>
        </div>
      </ShowTabs>
    </main>
  );
}
