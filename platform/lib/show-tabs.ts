// 演出頁手機切換的分頁；網址 ?tab= 用這些代號。
export const SHOW_TABS = [["all", "總覽"], ["notes", "筆記"], ["todos", "待辦"], ["money", "錢"], ["videos", "影片"]] as const;
export type ShowTab = (typeof SHOW_TABS)[number][0];
