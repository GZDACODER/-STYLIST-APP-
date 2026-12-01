"use client";

// The frame's line icons: the nav's (DashboardNav) plus the shell's own.
import { ICONS as BASE_ICONS } from "../DashboardNav";

export const ICONS = {
  ...BASE_ICONS,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 20 20" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18.5" cy="12" r="1.2" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  activity: <path d="M3.5 12h4l2.5-6 4 12 2.5-6h4" />,
  share: (
    <>
      <circle cx="17.5" cy="6" r="2.5" />
      <circle cx="6.5" cy="12" r="2.5" />
      <circle cx="17.5" cy="18" r="2.5" />
      <path d="M8.7 10.8l6.6-3.6M8.7 13.2l6.6 3.6" />
    </>
  ),
  followers: (
    <>
      <path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  // The Assistant: a plain speech bubble.
  ask: (
    <>
      <path d="M4.5 5.5h15v10.5h-8.5l-4 3.5V16h-2.5z" />
      <path d="M8.5 9.5h7M8.5 12.5h4.5" />
    </>
  ),
  // Briefings: a folded paper.
  briefing: (
    <>
      <path d="M4.5 4.5h12v14a2 2 0 0 0 2 2h-12a2 2 0 0 1-2-2z" />
      <path d="M16.5 8.5h3v10a2 2 0 0 1-2 2M7.5 8.5h6M7.5 12h6M7.5 15.5h4" />
    </>
  ),
  // Launch week: a flag.
  flag: (
    <>
      <path d="M6 21V3.5" />
      <path d="M6 4.5h11.5l-2.5 4 2.5 4H6" />
    </>
  ),
};

export function Icon({ name, size = 18, className = "" }) {
  return (
    <svg className={`sh-icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
