// 演出名稱的短寫法。不碰資料庫，瀏覽器端也能用。
/** 卡片與標題用：系列另外寫，名稱就不再重複「看我笑話｜」「現代問題維修中心｜」。 */
export const showTitle = (name: string): string => name.replace(/^(看我笑話|現代問題維修中心)｜\s*/, "").trim() || name;
/** 小標籤用的短名：維修中心要留著系列，才不會和看我笑話的同月號混在一起。 */
export const shortShowName = (name: string): string => (/^現代問題維修中心｜/.test(name) ? `維修中心 ${showTitle(name)}` : showTitle(name));
