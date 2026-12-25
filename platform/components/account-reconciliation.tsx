"use client";
// 財務總覽最下方的「射程範圍帳戶」（spec: account-reconciliation）。
// 最後更新：2026-12-25　誰幫忙的：Cub／Claude Code（Claude Opus 5.6）
// 修改摘要：新增。兩邊各有多少錢、輸入銀行餘額看差額、標記還沒進出帳戶的收支。輸入的餘額只在畫面上比對，不儲存。
import { useState, useTransition } from "react";
import { setCashPending } from "@/app/(app)/finance/actions";
import { formatMonthDay } from "@/lib/dates";
import { POOL_LABEL, type AccountSplit, type Pool } from "@/lib/finance/account";

export type AccountRow = { id: string; pool: Pool; date: string; showName: string; category: string; notes: string; amount: number; future: boolean };

const money = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;

function parts(split: AccountSplit, pool: Pool): [string, number][] {
  const p = split[pool];
  const rows: [string, number][] = [
    [pool === "studio" ? "8 位成員還沒領的分潤" : "傑哥、柏文還沒領的", p.unpaid],
    ["共同基金", p.fund],
    ["稅務預留", p.taxReserve],
    ["欠成員的代墊", p.advancesOwed],
    ["扣掉：已登記、還沒入帳", -Math.max(0, p.pendingNet)],
    ["加上：已登記、還沒付出去", Math.max(0, -p.pendingNet)],
  ];
  return rows.filter(([, v], i) => i === 0 || Math.round(v) !== 0);
}

export default function AccountReconciliation({ split, pending, candidates }: { split: AccountSplit; pending: AccountRow[]; candidates: AccountRow[] }) {
  const [actual, setActual] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const typed = actual.replace(/[,\s$]/g, "");
  const value = typed !== "" && Number.isFinite(Number(typed)) ? Number(typed) : null;
  const diff = value === null ? null : Math.round(value - split.total);

  const mark = (id: string, on: boolean) => {
    const fd = new FormData();
    fd.set("id", id);
    fd.set("pending", on ? "1" : "0");
    setError("");
    start(async () => {
      try {
        const r = await setCashPending(fd);
        if (!r.ok) setError(r.error);
      } catch {
        setError("沒有存成功，請再試一次");
      }
    });
  };
  const row = (r: AccountRow, on: boolean) => (
    <li key={r.id}>
      <div>
        <b>{r.notes || r.category}</b>
        <span>{formatMonthDay(r.date)}・{r.showName}・{POOL_LABEL[r.pool]}</span>
      </div>
      <span className={`amount ${r.amount >= 0 ? "pos" : "neg"}`}>{money(r.amount)}</span>
      {r.future ? <span className="tag">日期還沒到</span> : <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => mark(r.id, !on)}>
        {on ? (r.amount >= 0 ? "已入帳" : "已付款") : r.amount >= 0 ? "還沒入帳" : "還沒付款"}
      </button>}
    </li>
  );

  return (
    <section id="account">
      <div className="section"><h2>射程範圍帳戶</h2><span>到今天為止，不分年度</span></div>
      <div className="acct-pools">
        {(["studio", "duo"] as const).map((pool) => (
          <div key={pool} className="acct-pool">
            <h3>{POOL_LABEL[pool]}</h3>
            <strong>{money(split[pool].balance)}</strong>
            <dl>{parts(split, pool).map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{money(v)}</dd></div>)}</dl>
          </div>
        ))}
      </div>
      <div className="acct-check">
        <div><span>帳戶應該有</span><strong>{money(split.total)}</strong></div>
        <label className="field">
          <span>銀行現在的餘額</span>
          <input className="input" inputMode="numeric" autoComplete="off" placeholder="輸入後比對，不會儲存" value={actual} onChange={(e) => setActual(e.target.value)} />
        </label>
        <div role="status">
          {typed !== "" && value === null ? <p>請輸入數字</p> : null}
          {diff === null ? null : diff === 0 ? <p className="ok">對上了，一毛不差</p> : diff > 0 ? (
            <p className="off"><b>銀行多了 {money(diff)}</b>可能有收入沒登記，或有支出、成員出款登記了但還沒匯出去。</p>
          ) : (
            <p className="off"><b>銀行少了 {money(-diff)}</b>可能有支出沒登記，或有收入登記了但還沒入帳。</p>
          )}
        </div>
      </div>
      {error ? <div className="notice bad" role="alert">{error}</div> : null}
      {pending.length ? <><h3 className="acct-sub">已登記，但錢還沒進出帳戶</h3><ul className="acct-rows">{pending.map((r) => row(r, true))}</ul></> : null}
      {candidates.length ? (
        <details className="acct-more">
          <summary>還有哪筆錢沒進出帳戶？從最近 90 天挑</summary>
          <ul className="acct-rows">{candidates.map((r) => row(r, false))}</ul>
        </details>
      ) : null}
      <p className="fine">支薪好友只算專場、商演這類只有傑哥和柏文分的收支；兩人在工作室還沒領的分潤算工作室的錢。</p>
    </section>
  );
}
