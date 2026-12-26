// Claude 把待辦勾完成或取消完成；改內容、換人、刪除請到網頁。
import { revalidatePath } from "next/cache";
import { fail, json, readJson, withClaudeUser } from "@/lib/claude/http";
import { setTodoDone } from "@/lib/todos";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const { id } = await params;
    const { done } = await readJson(request);
    if (typeof done !== "boolean") return fail(400, "done 要是 true 或 false");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !(await setTodoDone(`user:${u.id}`, id, done, u.id))) return fail(404, "找不到這件待辦");
    revalidatePath("/todos");
    return json({ id, done });
  }, "todos");
}
