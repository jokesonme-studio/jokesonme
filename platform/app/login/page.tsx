import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth/current";
import { safeNextPath } from "@/lib/auth/session";
import LoginShell from "@/components/login-art";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const user = await getCurrentUser();
  if (user?.status === "approved") redirect(homeFor(user));
  if (user) redirect("/pending");
  return (
    <LoginShell>
      <h1 className="visually-hidden">登入看我笑話</h1>
      {sp.error ? <div className="notice" role="alert">登入沒有成功，請再試一次。</div> : null}
      <a className="btn btn-primary" href={`/api/auth/login?next=${encodeURIComponent(next)}`}>用 LINE 登入</a>
    </LoginShell>
  );
}
