import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth/current";
import LoginShell from "@/components/login-art";

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.status === "approved") redirect(homeFor(user));
  return (
    <LoginShell>
      <h1>{user.status === "revoked" ? "你的存取權已被停用" : "等待核准中"}</h1>
      <p>{user.display_name}，{user.status === "revoked" ? "如需恢復請聯絡傑哥。" : "傑哥核准後，重新整理這頁就能進入。"}</p>
      <form action="/api/auth/logout" method="post">
        <button className="btn btn-primary" type="submit">換一個 LINE 帳號</button>
      </form>
    </LoginShell>
  );
}
