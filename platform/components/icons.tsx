// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增影片播放圖示（IconVideo），給側欄「YouTube 排程」。前一輪：返回箭頭（IconArrowLeft）與分類標籤（IconLabel）。
// 線條圖示（導覽、按鈕用）。stroke 跟著文字顏色走，大小由 CSS 決定。
type P = { className?: string };
const svg = (path: React.ReactNode) =>
  function Icon({ className }: P) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {path}
      </svg>
    );
  };

// 導覽與記一筆用的實心圖示
const solid = (path: React.ReactNode) =>
  function Icon({ className }: P) {
    return <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{path}</svg>;
  };
export const IconHome = solid(<path d="M10.3 2.7a2.6 2.6 0 0 1 3.4 0l6.4 5.6c.6.5.9 1.2.9 2V18a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 3 18v-7.7c0-.8.3-1.5.9-2Z" />);
export const IconMic = solid(<><rect x="7.5" y="1.5" width="9" height="13" rx="4.5" /><path d="M4.5 11a7.5 7.5 0 0 0 15 0M12 18.500V22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></>);
export const IconTodo = solid(<path fillRule="evenodd" d="M6.5 2.500h11a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-11a4 4 0 0 1-4-4v-11a4 4 0 0 1 4-4Zm10.7 6.9-1.6-1.6-5 5-2.2-2.2-1.6 1.6 3.8 3.800Z" />);
export const IconCalendar = solid(<path fillRule="evenodd" d="M7 1.500a1.5 1.5 0 0 1 1.5 1.500v.5h7V3a1.5 1.5 0 0 1 3 0v.700A3.5 3.5 0 0 1 21.5 7v11a3.5 3.5 0 0 1-3.5 3.500H6A3.5 3.5 0 0 1 2.5 18V7a3.5 3.5 0 0 1 3-3.300V3A1.5 1.5 0 0 1 7 1.500ZM5.5 10v2.500h13V10Z" />);
export const IconNote = solid(<path fillRule="evenodd" d="M12 2.500c5.8 0 10 3.7 10 8.500s-4.2 8.5-10 8.500c-.9 0-1.7-.1-2.5-.2L5 21.900c-.9.5-1.7-.1-1.6-1l.4-3.700C2.7 15.5 2 13.4 2 11c0-4.8 4.2-8.5 10-8.500ZM7 8v2.200h10V8Zm0 4.300v2.200h6.500v-2.200Z" />);
export const IconMoney = solid(<path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1.1 3.800v1.300C9 7.5 8 8.6 8 10c0 3.3 5.2 2.4 5.2 4 0 .6-.6.9-1.4.9-1 0-1.9-.4-2.6-1.100l-1.5 1.700c.8.8 1.9 1.3 3.2 1.500v1.300h2.200v-1.300c1.9-.3 3-1.5 3-3 0-3.5-5.3-2.6-5.3-4.1 0-.5.5-.8 1.3-.8.8 0 1.6.3 2.2.8l1.3-1.800a5 5 0 0 0-2.5-1.100V5.800Z" />);
export const IconToolbox = solid(<><path fillRule="evenodd" d="M9.5 3h5A2.5 2.5 0 0 1 17 5.500V7h1.500A3.5 3.5 0 0 1 22 10.500V12H2v-1.500A3.5 3.5 0 0 1 5.5 7H7V5.500A2.5 2.5 0 0 1 9.5 3Zm0 2.200V7h5V5.200Z" /><path d="M2 14h7v2h6v-2h7v3.500a3.5 3.5 0 0 1-3.5 3.500h-13A3.5 3.5 0 0 1 2 17.500Z" /></>);
export const IconDev = solid(<path fillRule="evenodd" d="M6 3h12a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm.2 6.300L8.9 12l-2.700 2.700 1.600 1.600L12.100 12 7.800 7.700ZM12.500 14.200v2.200h5v-2.200Z" />);
export const IconPlus = svg(<path d="M12 5v14M5 12h14" strokeWidth="3" />);
export const IconEdit = svg(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>);
export const IconChevron = svg(<path d="M9 5l7 7-7 7" />);
export const IconChevronLeft = svg(<path d="M15 5l-7 7 7 7" />);
export const IconGrip = svg(<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="2.8" />);
export const IconTrash = svg(<><path d="M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13" /><path d="M10 11v5.5M14 11v5.5" /></>);
export const IconMore = svg(<path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />);
export const IconClose = svg(<path d="M7 7l10 10M17 7L7 17" />);
export const IconArchive = svg(<><rect x="3.5" y="4.5" width="17" height="4" rx="1" /><path d="M5 8.5v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-10" /><path d="M10 12.5h4" /></>);
export const IconRestore = svg(<><path d="M4.5 9.5h10a5 5 0 0 1 0 10H9" /><path d="M8 6l-3.5 3.5L8 13" /></>);
export const IconInbox = svg(<><path d="M4 13l2.5-8h11L20 13v6H4z" /><path d="M4 13h5l1.5 2.5h3L15 13h5" /></>);
export const IconSearch = svg(<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>);
export const IconFilter = svg(<path d="M4 5.5h16l-6.2 7.2v5.3l-3.6 1.5v-6.8z" />);
export const IconSort = svg(<><path d="M8 6v12M5 9l3-3 3 3" /><path d="M16 18V6M13 15l3 3 3-3" /></>);
export const IconGrid = svg(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>);
export const IconList = svg(<><path d="M4.5 7h15M4.5 12h15M4.5 17h15" /></>);
export const IconArrowLeft = svg(<path d="M19.5 12h-15M10.5 6l-6 6 6 6" />);
export const IconLabel = svg(<><path d="M3.5 6.5A2 2 0 0 1 5.5 4.5h7.6a2 2 0 0 1 1.5.7l5.2 6a1.4 1.4 0 0 1 0 1.8l-5.2 6a2 2 0 0 1-1.5.7H5.5a2 2 0 0 1-2-2z" /><circle cx="8.5" cy="12" r="1.4" /></>);
export const IconCheck = svg(<path d="M5.5 12.5l4.2 4.2L18.5 7.5" />);
