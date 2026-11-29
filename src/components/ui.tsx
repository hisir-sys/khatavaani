"use client";
import { useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from "react";
import { useStore } from "@/lib/store";

/** Translucent chrome surface: blur + saturate + hairline + soft shadow (see .glass in globals.css).
 *  Used only for navigation, sheets and the mic halo, the way Apple uses material. */
export function GlassSurface({
  children, className = "", as: Tag = "div", style, ...rest
}: { children?: ReactNode; className?: string; as?: ElementType; style?: CSSProperties } & Record<string, unknown>) {
  return (
    <Tag className={`glass ${className}`} style={style} {...rest}>
      {children}
    </Tag>
  );
}

/** One language at a time: Hindi when the app language is Hindi, English otherwise (English is the base). */
export function Bi({ hi, en, className = "" }: { hi: string; en: string; className?: string }) {
  const { settings } = useStore();
  return <span className={className}>{settings.lang === "hi-IN" ? hi : en}</span>;
}

// SF-Symbols-style line icons (original drawings, 24px grid, round caps).
const P: Record<string, ReactNode> = {
  mic: <><rect x="9" y="3" width="6" height="11.5" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>,
  home: <path d="M4 11.2L12 4l8 7.2V19a1 1 0 0 1-1 1h-4.2v-5.4H9.2V20H5a1 1 0 0 1-1-1z" />,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14.5c2.6 0 4.5 1.7 4.5 4.5" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  shield: <><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M8.8 12l2.2 2.2 4.2-4.4" /></>,
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" stroke="none" />,
  send: <><path d="M12 19V5M6 11l6-6 6 6" /></>,
  undo: <><path d="M9 7L4 12l5 5" /><path d="M4 12h9a6 6 0 0 1 6 6" /></>,
  wifioff: <><path d="M3 3l18 18M8.5 8.8A12 12 0 0 0 2.5 12M5.5 15a9 9 0 0 1 4-2.4M15.5 12.6A9 9 0 0 1 18.5 15M12 19.5h.01M12 6.5c3.7 0 7 1.5 9.5 4" /></>,
  keyboard: <><rect x="2.5" y="6" width="19" height="12" rx="3" /><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7 14h10" /></>,
  chevron: <path d="M9.5 5l7 7-7 7" />,
  back: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14" />,
  upload: <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: <><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.5h.01" /></>,
  phone: <path d="M6 3h3l1.5 4.5-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2L21 15v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" />,
  wa: <><path d="M4 20l1.3-4.2A8 8 0 1 1 8.5 19z" /><path d="M9 9.5c.3 2.4 2.6 4.7 5 5l1.2-1.2-2-1-.8.7a4 4 0 0 1-1.8-1.8l.7-.8-1-2z" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  doc: <><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  rupee: <path d="M7 5h10M7 9h10M7 5c5 0 6 2 6 4s-1 4-6 4l6 6" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  speaker: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></>,
  book: <><path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h10" /></>,
  trend: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
};

export function Icon({ name, size = 24, className = "", stroke = 2 }: { name: string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      {P[name] ?? null}
    </svg>
  );
}

/** Large title that collapses into a compact glass nav bar once scrolled, like iOS.
 *  Shows one language; `caption` is the optional small secondary line (Home only). */
export function PageHeader({ hi, en, right, back, caption }: { hi: string; en: string; right?: ReactNode; back?: ReactNode; caption?: string }) {
  const { settings } = useStore();
  const isHi = settings.lang === "hi-IN";
  const title = isHi ? hi : en.split(" · ")[0];
  const ref = useRef<HTMLHeadingElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0, rootMargin: "-8px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div className={`navbar ${compact ? "on" : ""}`} aria-hidden="true">{title}</div>
      {back}
      <header className="page-head">
        <div>
          <h1 className="large-title" ref={ref}>{title}</h1>
          {caption ? <div className="subtitle" lang={isHi ? "en" : "hi"}>{caption}</div> : null}
        </div>
        {right}
      </header>
    </>
  );
}

/** Bottom sheet (centered dialog on large screens). Closes on scrim tap or Escape. */
export function Sheet({ children, onClose, label }: { children: ReactNode; onClose?: () => void; label: string }) {
  useEffect(() => {
    if (!onClose) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <GlassSurface className="sheet">
        <div className="grab" />
        {children}
      </GlassSurface>
    </div>
  );
}

const PALETTE = ["#5e5ce6", "#0a84ff", "#30b0c7", "#34c759", "#ff9f0a", "#ff6482", "#bf5af2", "#ac8e68"];
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: PALETTE[h % PALETTE.length] }} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

/** Up/down badge. For money owed to the shop, UP is bad (red) and DOWN is good (green). */
export function Trend({ change, hiLabel = true }: { change: number; hiLabel?: boolean }) {
  const r = Math.round(change);
  if (r === 0) return <span className="badge flat">—</span>;
  const up = r > 0;
  return (
    <span className={`badge ${up ? "up" : "down"}`} title={up ? "More due than before" : "Less due than before"}>
      <Icon name={up ? "up" : "down"} size={13} stroke={2.6} />
      ₹{Math.abs(r).toLocaleString("en-IN")}
      {hiLabel ? <span className="sr">{up ? " more due" : " less due"}</span> : null}
    </span>
  );
}
