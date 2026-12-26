// Claude 加一筆內部行程；檢查與寫入跟網頁、LINE 的 /行程 用同一組函式。
import { revalidatePath } from "next/cache";
import { fail, json, readJson, str, withClaudeUser } from "@/lib/claude/http";
import { createEvent, validateEvent } from "@/lib/events";

export async function POST(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const body = await readJson(request);
    const input = validateEvent({ date: str(body.date), time: str(body.time), title: str(body.title), notes: str(body.notes) });
    if ("error" in input) return fail(400, input.error);
    const id = await createEvent(`user:${u.id}`, input, u.id);
    revalidatePath("/calendar");
    return json({ id, ...input, url: `${new URL(request.url).origin}/calendar?m=${input.date.slice(0, 7)}&d=${input.date}` }, 201);
  }, "planning");
}
