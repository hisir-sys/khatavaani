"use client";
import type { CSSProperties, ElementType, ReactNode } from "react";

/** Glass surface. Web: translucent layer + backdrop blur/saturate + hairline border + soft shadow (see .glass).
 *  On iOS-native this is where expo-glass-effect's GlassView would be used; this build targets the web. */
export function GlassSurface({
  children, className = "", strong = false, as: Tag = "div", style, ...rest
}: {
  children?: ReactNode; className?: string; strong?: boolean; as?: ElementType; style?: CSSProperties;
} & Record<string, unknown>) {
  return (
    <Tag className={`glass ${strong ? "glass-strong" : ""} ${className}`} style={style} {...rest}>
      {children}
    </Tag>
  );
}

/** Hindi label with English secondary. */
export function Bi({ hi, en, className = "" }: { hi: string; en: string; className?: string }) {
  return (
    <span className={`bi ${className}`}>
      <span className="bi-hi">{hi}</span>
      <span className="bi-en">{en}</span>
    </span>
  );
}

const P: Record<string, ReactNode> = {
  mic: <><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" stroke="none" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  home: <><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></>,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14.5c2.6 0 4.5 1.7 4.5 4.5" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  shield: <><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M8.8 12l2.2 2.2 4.2-4.4" /></>,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
  send: <path d="M4 12l16-8-6 16-2.5-6.5z" />,
  undo: <><path d="M9 7L4 12l5 5" /><path d="M4 12h9a6 6 0 0 1 6 6" /></>,
  wifioff: <><path d="M3 3l18 18M8.5 8.8A12 12 0 0 0 2.5 12M5.5 15a9 9 0 0 1 4-2.4M15.5 12.6A9 9 0 0 1 18.5 15M12 19.5h.01M12 6.5c3.7 0 7 1.5 9.5 4" /></>,
  keyboard: <><rect x="2.5" y="6" width="19" height="12" rx="3" /><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7 14h10" /></>,
  chevron: <path d="M9 5l7 7-7 7" />,
  back: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <><path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14" /></>,
  upload: <><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: <><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.5h.01" /></>,
  phone: <><path d="M6 3h3l1.5 4.5-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2L21 15v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" /></>,
  wa: <><path d="M4 20l1.3-4.2A8 8 0 1 1 8.5 19z" /><path d="M9 9.5c.3 2.4 2.600 4.700 5 5l1.2-1.200-2-1-.8.7a4 4 0 0 1-1.800-1.800l.7-.8-1-2z" /></>,
  list: <><path d="M8 6h12M8 12h12M8 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.500" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  moon: <path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z" />,
  doc: <><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  rupee: <><path d="M7 5h10M7 9h10M7 5c5 0 6 2 6 4s-1 4-6 4l6 6" /></>,
};

export function Icon({ name, size = 24, className = "", stroke = 2 }: { name: keyof typeof P | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {P[name] ?? null}
    </svg>
  );
}
