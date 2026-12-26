"use client";
// 記一筆（spec quick-capture）：每一頁都能開，先寫，再決定它是什麼。猜類型的規則在 lib/capture.ts。
// 存檔走各頁原本的寫入流程，不另外開一條；收支一律接到完整的收支表單，由人確認金額、分類與分配後才存。
// 網址加 ?capture=todo&text=… 會打開並填好內容，但不會自己存（給捷徑和用瀏覽器操作的 agent）。
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState } from "react";
import { addEvent } from "@/app/(app)/calendar/actions";
import { saveTransaction } from "@/app/(app)/finance/actions";
import { createIdea } from "@/app/(app)/ideas/actions";
import { createTodo } from "@/app/(app)/todos/actions";
import { Figure } from "@/components/character";
import { IconCalendar, IconMoney, IconNote, IconTodo } from "@/components/icons";
import ShowPicker, { type PickerData } from "@/components/show-picker";
import { TxSheet } from "@/components/tx-board";
import { CAPTURE_KINDS, kindFor, parseAmount, tooLong, type CaptureKind } from "@/lib/capture";
import { formatMonthDay } from "@/lib/dates";
import type { Mood } from "@/lib/characters";
import { shortShowName } from "@/lib/show-name";

type Target = { id: string; name: string };
export type CaptureData = {
  picker: PickerData; ledgers: Target[]; members: readonly string[]; incomeCategories: readonly string[]; expenseCategories: readonly string[];
};
type OpenWith = { kind?: CaptureKind; showId?: string; date?: string; text?: string };

const KIND_ICON = { note: IconNote, todo: IconTodo, money: IconMoney, event: IconCalendar } as const;
const FAILED = "沒有存成功，請再試一次";
const Open = createContext<(o?: OpenWith) => void>(() => {});
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

export function CaptureButton({ className, label, children, ...open }: OpenWith & { className?: string; label?: string; children: React.ReactNode }) {
  const go = useContext(Open);
  return <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={() => go(open)}>{children}</button>;
}

function OpenFromUrl({ onOpen }: { onOpen: (o: OpenWith) => void }) {
  const sp = useSearchParams();
  const kind = sp.get("capture");
  useEffect(() => {
    if (kind === null) return;
    onOpen({ kind: CAPTURE_KINDS.find((k) => k.key === kind)?.key, text: (sp.get("text") ?? "").slice(0, 2000), date: sp.get("date") ?? undefined });
    const url = new URL(window.location.href);
    for (const k of ["capture", "text", "date"]) url.searchParams.delete(k);
    window.history.replaceState(null, "", url);
  }, [kind, sp, onOpen]);
  return null;
}

export default function CaptureProvider({ data: promise, enabled, meId, me, today, children }: {
  data: Promise<CaptureData | null>; enabled: boolean; meId: string; me: string; today: string; children: React.ReactNode;
}) {
  const path = usePathname();
  const [data, setData] = useState<CaptureData | null>(null);
  const [opened, setOpened] = useState<(OpenWith & { n: number }) | null>(null);
  const [draft, setDraft] = useState(""); // 不小心點到外面不會弄丟已經打的字
  const [toast, setToast] = useState<{ text: string; mood: Mood; n: number } | null>(null);
  useEffect(() => { let on = true; promise.then((d) => { if (on) setData(d); }, () => {}); return () => { on = false; }; }, [promise]);

  const open = useCallback((o: OpenWith = {}) => { if (o.text) setDraft(o.text); setOpened({ ...o, n: Date.now() }); }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // N：筆記頁有自己的「新筆記」快速鍵，那一頁不搶
  useEffect(() => {
    if (!enabled || path === "/ideas") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? "") || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, path, open]);

  // 預設放在正在看的那一場；不在演出頁就放下一場
  const pageShow = /^\/(?:finance\/)?shows\/([0-9a-f-]{36})$/.exec(path)?.[1];
  return (
    <Open.Provider value={open}>
      {children}
      {enabled ? <Suspense fallback={null}><OpenFromUrl onOpen={open} /></Suspense> : null}
      {opened && enabled ? (
        <CapturePanel
          key={opened.n} data={data} meId={meId} me={me} today={today} text={draft} setText={setDraft}
          kind={opened.kind} date={opened.date} showId={opened.showId ?? pageShow}
          onClose={() => setOpened(null)}
          onStored={(text) => { setDraft(""); setOpened(null); setToast({ text, mood: "laugh", n: Date.now() }); }}
        />
      ) : null}
      <div role="status" aria-live="polite">
        {toast ? <div key={toast.n} className="toast"><Figure shape="jelly" tone="orange" mood={toast.mood} />{toast.text}</div> : null}
      </div>
    </Open.Provider>
  );
}

function CapturePanel(props: {
  data: CaptureData | null; meId: string; me: string; today: string; text: string; setText: (t: string) => void;
  kind?: CaptureKind; date?: string; showId?: string; onClose: () => void; onStored: (message: string) => void;
}) {
  const { data, text, onClose } = props;
  const router = useRouter();
  const [picked, setPicked] = useState<CaptureKind | null>(props.kind ?? null);
  const [chosen, setChosen] = useState<string | null | undefined>(props.showId); // undefined = 還沒動過，用預設
  const [date, setDate] = useState(props.date ?? "");
  const [time, setTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [money, setMoney] = useState<Target | null>(null);
  const saving = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const kind = kindFor(text, picked);

  const targets = data ? [...(data.picker.next ? [data.picker.next] : []), ...data.picker.upcoming, ...data.picker.more, ...data.ledgers] : [];
  const showId = chosen === undefined ? (data?.picker.next?.id ?? null) : chosen;
  const target = targets.find((t) => t.id === showId) ?? null;
  const performance = target && !data?.ledgers.includes(target) ? target : null; // 筆記和待辦只能放在演出

  // 打開時游標放進文字框；關掉時回到原本按的按鈕
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.();
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") { e.stopPropagation(); close(); }
    else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); }
    else if (e.key === "Tab" && box.current) {
      const f = [...box.current.querySelectorAll<HTMLElement>("button, textarea, input")].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent);
      const [first, last] = [f[0], f.at(-1)!];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  const close = () => { if (!saving.current) onClose(); }; // 存到一半不關，免得清掉下一則或存兩次
  const store = async (run: () => Promise<string>) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const message = await run();
      props.onStored(message);
      router.refresh();
    } catch (err) {
      setError(err instanceof Known ? err.message : FAILED);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const save = async () => {
    const t = text.trim();
    if (!t) { setError("先寫一點東西"); input.current?.focus(); return; }
    const long = tooLong(kind, t);
    if (long) { setError(long); input.current?.focus(); return; }
    if (kind === "event" && !date) { setError("選一個日期"); box.current?.querySelector<HTMLInputElement>("input[name=date]")?.focus(); return; }
    if (kind === "money") {
      if (!target) return setError("選一場演出或一個科目");
      setError(null);
      setMoney({ id: target.id, name: target.name });
      return;
    }
    await store(async () => {
      const at = performance ? `「${shortShowName(performance.name)}」` : "";
      if (kind === "note") {
        await createIdea(fd({ text: t, show_id: performance?.id ?? "" }));
        return at ? `記到${at}的筆記了` : "記到未分類筆記了";
      }
      if (kind === "todo") {
        await createTodo(fd({ title: t, due_date: date, show_id: performance?.id ?? "", assignees: props.meId }));
        return at ? `記到${at}的待辦了，歸你` : "記到你的待辦了";
      }
      // 第一行是標題，其餘放備註
      const [title, ...notes] = t.split("\n");
      const r = await addEvent(fd({ title, notes: notes.join("\n").trim(), date, time }));
      if (!r.ok) throw new Known(r.error);
      return `記到 ${formatMonthDay(date)}的行程了`;
    });
  };

  if (money && data) {
    return (
      <TxSheet
        showId={money.id} showName={money.name} members={data.members} incomeCategories={data.incomeCategories} expenseCategories={data.expenseCategories}
        me={props.me} today={props.today} initial={{ notes: text.trim().replace(/\s+/g, " ").slice(0, 200), amount: parseAmount(text) }} busy={busy} error={error} backLabel="回上一步"
        onBack={() => { if (saving.current) return; setError(null); setMoney(null); }} onClose={close} onDelete={() => {}}
        onSave={(form) => void store(async () => {
          const r = await saveTransaction(form);
          if (!r.ok) throw new Known(r.error);
          return `記到「${shortShowName(money.name)}」的收支了`;
        })}
      />
    );
  }

  return (
    <div className="sheet-backdrop" onClick={close} onKeyDown={onKeyDown}>
      <div className="capture" ref={box} role="dialog" aria-modal="true" aria-labelledby="capture-title" onClick={(e) => e.stopPropagation()}>
        <div className="peek" aria-hidden="true"><Figure shape="dome" tone="blue" mood="wow" /><Figure shape="jelly" tone="orange" mood="laugh" /></div>
        <form className="sheet" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <h2 id="capture-title" className="visually-hidden">記一筆</h2>
          <label className="ask">
            <span className="visually-hidden">要記什麼</span>
            <textarea ref={input} name="text" value={text} maxLength={5000} readOnly={busy} placeholder="先寫再說，例如：明信片 324 元" onChange={(e) => props.setText(e.target.value)} />
          </label>
          <fieldset>
            <legend>這是</legend>
            <div className="kinds">
              {CAPTURE_KINDS.map(({ key, label }) => {
                const Icon = KIND_ICON[key];
                return <button key={key} type="button" className={kind === key ? "on" : undefined} aria-pressed={kind === key} onClick={() => { setPicked(key); setError(null); }}><Icon />{label}</button>;
              })}
            </div>
          </fieldset>
          {kind === "event" || kind === "todo" ? (
            <fieldset>
              <legend>{kind === "event" ? "哪一天" : "哪天之前（可以不填）"}</legend>
              <div className="capture-when">
                <input className="input" type="date" name="date" aria-label={kind === "event" ? "日期" : "截止日"} value={date} onChange={(e) => { setDate(e.target.value); setError(null); }} />
                {kind === "event" ? <input className="input" type="time" name="time" aria-label="時間（可以不填）" value={time} onChange={(e) => setTime(e.target.value)} /> : null}
              </div>
            </fieldset>
          ) : null}
          {kind === "event" ? null : (
            <fieldset>
              <legend>放在</legend>
              {data ? (
                <>
                  <ShowPicker compact data={data.picker} value={kind === "money" ? showId : (performance?.id ?? null)} onChange={(id) => { setChosen(id); setError(null); }} allowNone={kind !== "money"} />
                  {kind === "money" && data.ledgers.length ? (
                    <div className="pick-chips compact ledgers" role="group" aria-label="非演出科目">
                      {data.ledgers.map((l) => <button key={l.id} type="button" className={`pick-chip${showId === l.id ? " on" : ""}`} aria-pressed={showId === l.id} onClick={() => { setChosen(l.id); setError(null); }}><span>{l.name}</span></button>)}
                    </div>
                  ) : null}
                </>
              ) : <p className="pick-hint">演出清單還沒讀到，先存也可以，會放在未分類。</p>}
            </fieldset>
          )}
          {error ? <div className="notice" role="alert">{error}</div> : null}
          <div className="capture-actions">
            <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? "存檔中…" : kind === "money" ? "填金額" : "記下來"}</button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => { props.setText(""); onClose(); }}>先不要</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** 伺服器說得出原因的失敗，直接把原因寫給人看。 */
class Known extends Error {}
