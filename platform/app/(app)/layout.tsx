import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { displayName, type UserRow } from "@/lib/auth/users";
import type { Role } from "@/lib/auth/access";
import { canCapture } from "@/lib/sections";
import { countPendingLines } from "@/lib/finance/oen";
import { loadShows, loadTurn } from "@/lib/home-data";
import { pickableShows, toPickerData } from "@/lib/shows";
import { INCOME_CATEGORIES, MANUAL_EXPENSE_CATEGORIES, MEMBERS } from "@/lib/finance/calc";
import { todayInTaipei } from "@/lib/dates";
import MainNav from "@/components/main-nav";
import CaptureProvider, { type CaptureData } from "@/components/capture";

/** 記一筆要用的選項。讀不到就回 null，面板照樣能記，只是不能選演出。 */
async function captureData(me: UserRow): Promise<CaptureData | null> {
  const today = todayInTaipei();
  const shows = await loadShows(me.id).catch(() => null);
  if (!shows) return null;
  return {
    picker: toPickerData(pickableShows(shows, today)),
    ledgers: shows.filter((s) => s.kind === "ledger").map((s) => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")),
    members: MEMBERS, incomeCategories: INCOME_CATEGORIES, expenseCategories: MANUAL_EXPENSE_CATEGORIES,
  };
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  if (!user) return children; // 每一頁的 requirePage 會帶著原本的網址去登入
  if (user.status !== "approved" || !user.role) redirect("/pending");
  const role: Role = user.role;
  // 這幾份資料都不等：先畫出頁面，讀到了再補上數字與選項
  const count = canCapture(role) ? loadTurn(user.id, role).then((l) => l.length, () => 0) : Promise.resolve(0);
  const pending = canCapture(role) ? countPendingLines(`user:${user.id}`).catch(() => 0) : Promise.resolve(0);
  const data = canCapture(role) ? captureData(user) : Promise.resolve(null);
  return (
    <CaptureProvider data={data} enabled={canCapture(role)} meId={user.id} me={displayName(user)} today={todayInTaipei()}>
      {children}
      <MainNav role={role} name={displayName(user)} member={user.member_name} count={count} pending={pending} />
    </CaptureProvider>
  );
}
