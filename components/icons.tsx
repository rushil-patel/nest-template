type P = { className?: string; filled?: boolean };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const IconHome = ({ className, filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" fill={filled ? "currentColor" : "none"} />
  </svg>
);
export const IconPeople = ({ className, filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <circle cx="9" cy="8.5" r="3.5" fill={filled ? "currentColor" : "none"} />
    <path d="M2.5 19.5c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5" fill={filled ? "currentColor" : "none"} />
    <path d="M15.5 5.2a3.3 3.3 0 0 1 0 6.6M17.8 14.8c1.9.6 3.2 2.1 3.7 4.7" />
  </svg>
);
export const IconBell = ({ className, filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15z" fill={filled ? "currentColor" : "none"} />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);
export const IconMe = ({ className, filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <circle cx="12" cy="8.5" r="4" fill={filled ? "currentColor" : "none"} />
    <path d="M4.5 20.5c1-3.8 3.9-5.8 7.5-5.8s6.5 2 7.5 5.8" fill={filled ? "currentColor" : "none"} />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconHeart = ({ className, filled }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill={filled ? "currentColor" : "none"} />
  </svg>
);
export const IconChat = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.2-3.3-.6L4 19.5l1.2-3.6A7.2 7.2 0 0 1 4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5z" />
  </svg>
);
export const IconClose = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconBack = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M15 5 8 12l7 7" />
  </svg>
);
export const IconPlay = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.4-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z" fill="currentColor" />
  </svg>
);
export const IconMore = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <circle cx="5.5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="18.5" cy="12" r="1.7" />
  </svg>
);
export const IconShare = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" />
  </svg>
);
/** The feed of prints: two stacked cards. */
export const IconPrints = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <rect x="5" y="3.5" width="14" height="10" rx="1.5" />
    <rect x="5" y="16.5" width="14" height="4" rx="1.5" />
  </svg>
);
/** The gallery: a grid of tiles. */
export const IconGrid = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
  </svg>
);
/** Letters: an envelope. */
export const IconLetter = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <rect x="3.5" y="6" width="17" height="12.5" rx="1.5" />
    <path d="m4 6.8 8 6.2 8-6.2" />
  </svg>
);
/** Flipbook: pages fanned from a spine. */
export const IconFlip = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}>
    <rect x="7" y="4" width="12" height="15" rx="1.5" />
    <path d="M4.5 7v11.5A1.5 1.5 0 0 0 6 20h9.5" />
  </svg>
);
