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

export const IconTodo = svg(<><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 12.2l2.4 2.3 4.6-4.8" /></>);
export const IconNote = svg(<><path d="M6 3.5h8.5L19 8v12.5H6z" /><path d="M14 3.5V8h5" /><path d="M9 12.5h6M9 16h4" /></>);
export const IconMic = svg(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></>);
export const IconCalendar = svg(<><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
export const IconMoney = svg(<><rect x="3" y="6" width="18" height="12" rx="3" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v5M17.5 9.5v5" /></>);
export const IconPlus = svg(<path d="M12 5v14M5 12h14" />);
export const IconEdit = svg(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>);
export const IconChevron = svg(<path d="M9 5l7 7-7 7" />);
export const IconChevronLeft = svg(<path d="M15 5l-7 7 7 7" />);
export const IconHome = svg(<><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-6h4v6" /></>);
export const IconTicket = svg(<><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" /><path d="M14 6v12" strokeDasharray="2 2.5" /></>);
export const IconToolbox = svg(<><rect x="3.5" y="8" width="17" height="11.5" rx="2.5" /><path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2" /><path d="M3.5 13h17M10.5 13v2h3v-2" /></>);
export const IconDeal = svg(<><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.6 6.6a1.5 1.5 0 0 1-2.1 0z" /><circle cx="8" cy="8" r="1.6" /></>);
export const IconVideo = svg(<><rect x="3" y="5" width="18" height="14" rx="4" /><path d="M10.5 9.3v5.4l4.5-2.7z" /></>);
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
