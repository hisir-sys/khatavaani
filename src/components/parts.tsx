"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Choice, Reply } from "@/lib/assistant";
import { num, rupees, whenShort } from "@/lib/format";
import type { LedgerEvent } from "@/lib/ledger";
import { useStore } from "@/lib/store";
import type { Status } from "@/lib/useAssistant";
import { Bi, GlassSurface, Icon } from "./ui";

const PATTERN = [0.45, 0.75, 1, 0.7, 0.95, 0.6, 0.85, 0.5, 0.35];

export function MicOrb({ status, level, onPress, blocked }: { status: Status; level: number; onPress: () => void; blocked: boolean }) {
  const live = status === "listening";
  return (
    <div className="orb-wrap">
      <span className={`orb-halo two ${live ? "live" : ""}`} />
      <span className={`orb-halo ${live ? "live" : ""}`} />
      <button
        type="button" onClick={onPress} aria-label={live ? "Stop listening" : "Speak"} aria-pressed={live}
        className={`orb ${live ? "live" : ""} ${blocked ? "off" : ""}`}
      >
        {live ? (
          <span className="wave" aria-hidden="true">
            {PATTERN.map((p, i) => (
              <i key={i} style={{ height: 8 + (0.15 + level * 0.85) * 56 * p * (0.65 + Math.random() * 0.35) }} />
            ))}
          </span>
        ) : status === "thinking" ? (
          <span className="wave" aria-hidden="true">
            {PATTERN.map((p, i) => <i key={i} style={{ height: 10 + p * 10 }} />)}
          </span>
        ) : (
          <Icon name="mic" size={64} stroke={1.8} />
        )}
      </button>
    </div>
  );
}

const TONE = {
  ok: { bg: "var(--green)", icon: "check" },
  ask: { bg: "var(--blue)", icon: "mic" },
  info: { bg: "#8e8e93", icon: "doc" },
  warn: { bg: "var(--orange)", icon: "alert" },
  error: { bg: "var(--red)", icon: "alert" },
} as const;

export function ResultCard({ reply, onPick }: { reply: Reply; onPick: (c: Choice) => void }) {
  const tone = TONE[reply.tone];
  return (
    <GlassSurface strong className="card pop" aria-live="polite" key={reply.text}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <span className="icon-bubble" style={{ background: tone.bg }}><Icon name={tone.icon} size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="result-text">{reply.text}</div>
          {reply.name && reply.balance !== undefined && reply.intent !== "DUES" && (
            <Link href={`/customer?name=${encodeURIComponent(reply.name)}`} className="press" style={{ display: "inline-flex", gap: 8, marginTop: 10, alignItems: "center", fontWeight: 700, color: "var(--blue)", minHeight: 44 }}>
              {reply.name} · {reply.balance < 0 ? `${rupees(reply.balance)} advance` : `${rupees(reply.balance)} baaki`} <Icon name="chevron" size={16} />
            </Link>
          )}
        </div>
      </div>
      {reply.rows && reply.rows.length > 0 && (
        <div className="inset" style={{ marginTop: 14 }}>
          {reply.rows.slice(0, 6).map((r) => (
            <Link key={r.name} href={`/customer?name=${encodeURIComponent(r.name)}`} className="row press">
              <span className="avatar">{r.name[0]}</span>
              <span className="grow t">{r.name}</span>
              <span className="amt due">{rupees(r.balance)}</span>
            </Link>
          ))}
        </div>
      )}
      {(reply.choices?.length || reply.actions?.length) ? (
        <div className="btn-row" style={{ marginTop: 14 }}>
          {reply.choices?.map((c) => (
            <button key={c.label} type="button" className={`btn press ${c.kind === "cancel" ? "gray" : "primary"}`} onClick={() => onPick(c)}>{c.label}</button>
          ))}
          {reply.actions?.map((a) =>
            a.href ? (
              <a key={a.label} className="btn green press" href={a.href} target="_blank" rel="noopener noreferrer"><Icon name="wa" size={20} /> {a.label}</a>
            ) : (
              <Link key={a.label} className="btn soft press" href={a.route ?? "/"}>{a.label}</Link>
            ),
          )}
        </div>
      ) : null}
    </GlassSurface>
  );
}

export function ClipButton({ id }: { id: string }) {
  const { getClip } = useStore();
  const [state, setState] = useState<"idle" | "playing" | "missing">("idle");
  const audio = useRef<HTMLAudioElement | null>(null);
  async function toggle() {
    if (state === "playing") {
      audio.current?.pause();
      setState("idle");
      return;
    }
    const url = await getClip(id);
    if (!url) {
      setState("missing");
      return;
    }
    const a = new Audio(url);
    audio.current = a;
    a.onended = () => setState("idle");
    a.onerror = () => setState("missing");
    setState("playing");
    a.play().catch(() => setState("missing"));
  }
  return (
    <button type="button" onClick={toggle} className="pill blue press" aria-label="Play voice clip" title={state === "missing" ? "Clip is not on this device" : "Play voice clip"} style={{ opacity: state === "missing" ? 0.5 : 1 }}>
      <Icon name={state === "playing" ? "check" : "play"} size={16} />
      {state === "missing" ? "—" : state === "playing" ? "…" : ""}
    </button>
  );
}

const KIND = {
  CREDIT: { hi: "उधार", en: "Credit", bg: "var(--orange)", icon: "rupee" },
  PAYMENT: { hi: "जमा", en: "Payment", bg: "var(--green)", icon: "check" },
  REVERSAL: { hi: "हटाया", en: "Reversed", bg: "#8e8e93", icon: "undo" },
} as const;

export function EntryRow({ e, reversed, showName = true }: { e: LedgerEvent; reversed?: boolean; showName?: boolean }) {
  const k = KIND[e.type];
  const body = (
    <>
      <span className="icon-bubble" style={{ background: k.bg }}><Icon name={k.icon} size={18} /></span>
      <span className="grow">
        <span className="t" style={{ display: "block", textDecoration: reversed ? "line-through" : "none", opacity: reversed ? 0.6 : 1 }}>
          {showName ? `${e.name} · ` : ""}{k.hi} <span className="mute" style={{ fontWeight: 500 }}>{k.en}</span>
        </span>
        <span className="s" style={{ display: "block" }}>{whenShort(e.ts)}{e.items ? ` · ${e.items}` : ""}{reversed ? " · reversed" : ""}</span>
      </span>
      <span className={`amt ${e.delta > 0 ? "due" : "paid"}`} style={{ opacity: reversed ? 0.5 : 1 }}>
        {e.delta > 0 ? "+" : "−"}₹{num(e.delta / 100)}
      </span>
      {e.clipHash && <ClipButton id={e.id} />}
    </>
  );
  return <div className="row">{body}</div>;
}

export { Bi };
