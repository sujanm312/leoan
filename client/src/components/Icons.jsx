const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' };

export const IconUser = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>
);
export const IconHeart = (p) => (
  <svg {...base} {...p}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" /></svg>
);
export const IconBag = (p) => (
  <svg {...base} {...p}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
);
export const IconChevron = (p) => (
  <svg {...base} width={10} height={10} {...p}><path d="M6 9l6 6 6-6" /></svg>
);
export const IconMenu = (p) => (
  <svg {...base} width={22} height={22} {...p}><path d="M3 7h18M3 12h18M3 17h18" /></svg>
);
export const IconClose = (p) => (
  <svg {...base} width={22} height={22} {...p}><path d="M5 5l14 14M19 5L5 19" /></svg>
);
export const IconArrow = (p) => (
  <svg {...base} width={14} height={14} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const IconPlay = (p) => (
  <svg {...base} width={14} height={14} {...p}><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
);
export const IconPause = (p) => (
  <svg {...base} width={14} height={14} {...p}><path d="M8 5v14M16 5v14" strokeWidth="2.4" /></svg>
);
export const IconSound = ({ muted, ...p }) => (
  <svg {...base} width={16} height={16} {...p}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" />}
  </svg>
);
export const IconPin = (p) => (
  <svg {...base} {...p}><path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z" /><circle cx="12" cy="9.8" r="2.3" /></svg>
);
export const IconPhone = (p) => (
  <svg {...base} {...p}><path d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect x="3" y="13" width="4" height="6" rx="1.5" /><rect x="17" y="13" width="4" height="6" rx="1.5" /></svg>
);
export const IconBell = (p) => (
  <svg {...base} {...p}><path d="M4 18h16M6 18a6 6 0 0 1 12 0M12 9V7M10 7h4" /></svg>
);
export const IconMinus = (p) => <svg {...base} {...p}><path d="M6 12h12" /></svg>;
export const IconPlus = (p) => <svg {...base} {...p}><path d="M6 12h12M12 6v12" /></svg>;
export const IconLock = (p) => <svg {...base} {...p}><rect x="5" y="11" width="14" height="9" rx="1.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const IconCube = (p) => <svg {...base} {...p}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></svg>;
