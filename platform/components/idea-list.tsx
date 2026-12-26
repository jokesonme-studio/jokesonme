"use client";
// 演出頁「大家的點子」（spec show-planning-page、idea-library）：每則筆記是作者說的一句話，自己的在右邊。
// 頂端直接輸入就存；點一則可以編輯、換演出、封存。先在畫面上生效（樂觀更新），背景再存。
import Empty from "@/components/empty";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { assignIdea, createIdea, setIdeaArchived, updateIdea } from "@/app/(app)/ideas/actions";
import { Character } from "@/components/character";
import { formatTaipeiDateTime } from "@/lib/dates";
import ShowPicker, { type PickerData } from "@/components/show-picker";
import RichText from "@/components/rich-text";

export type IdeaView = { id: string; text: string; author: string; member: string | null; mine: boolean; when: string; showId: string | null; viaLine: boolean };

type Patch = { kind: "add"; idea: IdeaView } | { kind: "update"; id: string; text: string } | { kind: "remove"; id: string };

function applyPatch(list: IdeaView[], p: Patch): IdeaView[] {
  if (p.kind === "add") return [p.idea, ...list];
  if (p.kind === "remove") return list.filter((i) => i.id !== p.id);
  return list.map((i) => (i.id === p.id ? { ...i, text: p.text } : i));
}

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

export default function IdeaList(props: { ideas: IdeaView[]; picker: PickerData; contextShowId: string; me: string; meMember: string | null; emptyText: React.ReactNode }) {
  const [ideas, patch] = useOptimistic(props.ideas, applyPatch);
  const [, start] = useTransition();
  const [editing, setEditing] = useState<IdeaView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<void>, p: Patch) => {
    setError(null);
    start(async () => {
      patch(p);
      try {
        await fn();
      } catch {
        setError("剛剛的操作沒有存成功，請再試一次");
      }
    });
  };

  return (
    <>
      <Composer
        member={props.meMember}
        onSave={(text) => run(
          () => createIdea(fd({ text, show_id: props.contextShowId })),
          { kind: "add", idea: { id: `tmp-${Date.now()}`, text, author: props.me, member: props.meMember, mine: true, when: new Date().toISOString(), showId: props.contextShowId, viaLine: false } },
        )}
      />
      {error ? <div className="notice" role="alert">{error}</div> : null}
      {ideas.length === 0 ? <div className="tile"><Empty>{props.emptyText}</Empty></div> : null}
      {ideas.map((i) => {
        const saved = !i.id.startsWith("tmp-");
        return (
          <article key={i.id} className={`say${i.mine ? " mine" : ""}`}>
            <Character member={i.member} />
            {/* 內容含標題、條列等區塊元素，不能放在 <button> 裡；改用可點、可用鍵盤操作的 div */}
            <div
              className={`say-text idea-body${saved ? " editable" : ""}`} role={saved ? "button" : undefined} tabIndex={saved ? 0 : undefined} aria-label={saved ? `編輯${i.author}的筆記：${i.text.slice(0, 40)}` : undefined}
              onClick={(e) => { if (saved && !(e.target as HTMLElement).closest("a")) setEditing(i); }}
              onKeyDown={(e) => { if (saved && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); setEditing(i); } }}
            >
              <RichText text={i.text} />
              <small>{i.author}・{formatTaipeiDateTime(i.when)}{i.viaLine ? "・LINE" : ""}</small>
            </div>
          </article>
        );
      })}

      {editing ? (
        <IdeaEditSheet
          idea={editing}
          picker={props.picker}
          onClose={() => setEditing(null)}
          onSave={(text, showId) => {
            const target = editing;
            setEditing(null);
            if (text !== target.text) run(() => updateIdea(fd({ id: target.id, text, show_id: target.showId ?? "" })), { kind: "update", id: target.id, text });
            if (showId !== target.showId) run(() => assignIdea(fd({ id: target.id, show_id: showId ?? "", from_show_id: target.showId ?? "" })), { kind: "remove", id: target.id });
          }}
          onArchive={(i) => {
            setEditing(null);
            run(() => setIdeaArchived(fd({ id: i.id, archive: "1", show_id: i.showId ?? "" })), { kind: "remove", id: i.id });
          }}
        />
      ) : null}
    </>
  );
}

/** 頂端直接寫，按存。⌘／Ctrl＋Enter 也能存。 */
function Composer({ member, onSave }: { member: string | null; onSave: (text: string) => void }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    const t = text.trim();
    if (!t) return ref.current?.focus();
    onSave(t);
    setText("");
    if (ref.current) ref.current.style.height = "";
  };
  return (
    <form className="say mine" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Character member={member} mood="wow" />
      <div className="say-text composer">
        <textarea
          ref={ref}
          aria-label="寫筆記"
          placeholder="丟一個點子…"
          value={text}
          rows={1}
          maxLength={4000}
          onChange={(e) => {
            setText(e.target.value);
            // iPhone（LIFF）的 Safari 不支援 field-sizing，手動讓輸入框跟著內容長高
            e.currentTarget.style.height = "auto";
            e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
          }}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
        />
        <button className="btn btn-primary btn-sm" type="submit" disabled={!text.trim()}>存</button>
      </div>
    </form>
  );
}

function IdeaEditSheet(props: {
  idea: IdeaView; picker: PickerData; onClose: () => void; onSave: (text: string, showId: string | null) => void; onArchive: (i: IdeaView) => void;
}) {
  const [showId, setShowId] = useState<string | null>(props.idea.showId);
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="idea-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="idea-title">編輯筆記</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = String(new FormData(e.currentTarget).get("text") ?? "").trim();
            if (text) props.onSave(text, showId);
          }}
        >
          <label className="field">
            <span>內容</span>
            <textarea className="textarea" name="text" required maxLength={4000} autoFocus defaultValue={props.idea.text} style={{ minHeight: 160 }} />
          </label>
          <div className="field">
            <span>演出</span>
            <ShowPicker data={props.picker} value={showId} onChange={setShowId} />
          </div>
          <div className="actions">
            <button className="btn btn-primary" type="submit">儲存</button>
            <button className="btn btn-ghost" type="button" onClick={props.onClose}>取消</button>
          </div>
        </form>
        <div className="actions" style={{ marginTop: 16 }}>
          <button className="btn btn-danger" type="button" onClick={() => props.onArchive(props.idea)}>封存這則筆記</button>
        </div>
      </div>
    </div>
  );
}
