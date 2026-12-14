// 最後更新：2026-12-14 15:30（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：審查補修：處理邏輯搬到 lib/note-autosave-api.ts（可單元測試）；新增帳號比對（userId 不符回 401）、財務夥伴／停用帳號回 403、Content-Type 嚴格比對、沒有 Sec-Fetch-Site 時比對 Origin、演出／分類不對回 400、500 不透出資料庫錯誤。
//
// spec idea-library「Note autosave API」。用 route 而不是 server action：關分頁／離開頁面時要能用 fetch keepalive 送出最後內容。
// 只收同站請求：Content-Type 的 MIME 本體必須剛好是 application/json（跨站送這種格式一定要先 preflight，這裡不開 CORS）；
// Sec-Fetch-Site 不是 same-origin／none 一律 403，舊瀏覽器沒有這個標頭時改比對 Origin 與 host。
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current";
import { autosaveIdea } from "@/lib/ideas";
import { handleAutosave } from "@/lib/note-autosave-api";

export async function POST(request: Request): Promise<Response> {
  return handleAutosave(request, {
    getUser: getCurrentUser,
    save: autosaveIdea,
    revalidate: () => {
      revalidatePath("/ideas");
      revalidatePath("/shows", "layout");
    },
  });
}
