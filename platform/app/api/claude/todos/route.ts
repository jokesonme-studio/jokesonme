// Claude 查待辦、加待辦（spec claude-ticket-tools「Agent todo and event operations」）。
import { revalidatePath } from "next/cache";
import { fail, json, readJson, withClaudeUser } from "@/lib/claude/http";
import { parseTodo, todoView } from "@/lib/claude/ops";
import { listPerformances } from "@/lib/shows";
import { applyFilter, assignableUsers, compareTodos, createTodo, listTodos, listUsers, nameMap, type Filter } from "@/lib/todos";

const FILTERS: readonly Filter[] = ["mine", "all", "unclaimed"];

export async function GET(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const actor = `user:${u.id}` as const;
    const filter = (new URL(request.url).searchParams.get("filter") ?? "mine") as Filter;
    if (!FILTERS.includes(filter)) return fail(400, `filter 只能是：${FILTERS.join("、")}`);
    const [todos, users] = await Promise.all([listTodos(actor), listUsers(actor)]);
    const names = nameMap(users);
    const open = applyFilter(todos.filter((t) => !t.doneAt), filter, u.id).sort(compareTodos);
    return json({ todos: open.map((t) => todoView(t, (id) => names.get(id) ?? "成員")) });
  }, "todos");
}

export async function POST(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const actor = `user:${u.id}` as const;
    const [body, shows, users] = await Promise.all([readJson(request), listPerformances(actor), listUsers(actor)]);
    const names = nameMap(users);
    const people = assignableUsers(users).map((p) => ({ id: p.id, name: names.get(p.id) ?? "成員" }));
    const t = parseTodo(body, { me: u.id, people, shows });
    if (!t.ok) return fail(400, t.error);
    const { title, dueDate, show, assignees } = t.value;
    const id = await createTodo(actor, { title, dueDate, showId: show?.id ?? null, assignees, createdBy: u.id });
    revalidatePath("/todos");
    return json({ id, title, dueDate, show: show?.name ?? null, assignees: assignees.map((a) => names.get(a) ?? "成員"), url: `${new URL(request.url).origin}/todos` }, 201);
  }, "todos");
}
