// 一次讀完「現在該做什麼」（spec claude-ticket-tools「Agent overview」）：輪到我、下一場、這七天、下一支片。跟首頁用同一組函式。
import { loadAgenda } from "@/lib/calendar/agenda";
import { json, withClaudeUser } from "@/lib/claude/http";
import { moneyFormUrl, turnView, weekView } from "@/lib/claude/ops";
import { addDays, todayInTaipei } from "@/lib/dates";
import { loadTurnDetail } from "@/lib/home-data";
import { daysBetween, listPerformances, pickableShows, seriesOf } from "@/lib/shows";
import { nextUpload } from "@/lib/youtube-schedule";

export async function GET(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const actor = `user:${u.id}` as const;
    const { origin } = new URL(request.url);
    const today = todayInTaipei();
    const failed: string[] = [];
    const [turn, shows, agenda] = await Promise.all([
      loadTurnDetail(u.id, u.role, { withPr: true, withMoney: false }),
      listPerformances(actor),
      loadAgenda(actor, today, addDays(today, 6)).catch((err) => { console.error("[claude] agenda failed", err); failed.push("行程"); return null; }),
    ]);
    if (agenda && !("text" in agenda.feed)) failed.push("公開演出日曆");
    const { next } = pickableShows(shows, today);
    const film = nextUpload(today);
    return json({
      today,
      myTurn: turnView(turn.items, origin),
      nextShow: next ? {
        id: next.id, name: next.name, series: seriesOf(next), date: next.performanceDate, startTime: next.startTime, venue: next.venue,
        daysLeft: daysBetween(today, next.performanceDate!), url: `${origin}/shows/${next.id}`,
      } : null,
      sevenDays: agenda ? weekView(agenda.days, today) : null,
      nextUpload: film ? { date: film.date, title: film.title, url: `${origin}/youtube-schedule` } : null,
      unavailable: [...turn.failed, ...failed],
      money: { note: "金鑰碰不到財務。要記帳就把文字接在 formUrl 後面（先做網址編碼）給本人打開，看過再存；待核准的 Oen 也請本人到網頁看。", formUrl: moneyFormUrl(origin) },
    });
  }, "todos");
}
