"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Choice } from "@/lib/assistant";
import { num, rupees, whenShort } from "@/lib/format";
import type { LedgerEvent } from "@/lib/ledger";
import { useStore } from "@/lib/store";
import type { Status, Turn } from "@/lib/useAssistant";
import { Avatar, Icon } from "./ui";

const PATTERN = [0.45, 0.75, 1, 0.7, 0.95, 0.6, 0.85, 0.5, 0.35];

export function MicOrb({ status, level, onPress, blocked, flash, label }: { status: Status; level: number; onPress: () => void; blocked: boolean; flash?: "success" | "error" | null; label?: string }) {
  const live = status === "listening";
  const state = flash === "success" ? "success" : flash === "error" ? "error" : live ? "listening" : status === "thinking" ? "thinking" : "idle";
  return (
    <div className={`orb-wrap ${state}`}>
      <span className="ring r1" /><span className="ring r2" /><span className="ring r3" />
      <span className={`halo ${live ? "live" : ""}`} />
      <button type="button" onClick={onPress} aria-label={label ?? (live ? "Stop listening" : "Speak")} aria-pressed={live} className={`orb ${state} ${blocked ? "off" : ""}`}>
        {state === "success" ? (
          <Icon name="check" size={64} stroke={2.6} />
        ) : live || status === "thinking" ? (
          <span className="wave" aria-hidden="true">
            {PATTERN.map((p, i) => (
              <i key={i} style={{ height: live ? 10 + (0.12 + level * 0.88) * 56 * p : 10 + p * 12, opacity: live ? 1 : 0.7 }} />
            ))}
          </span>
        ) : (
          <Icon name="mic" size={60} stroke={1.9} />
        )}
      </button>
    </div>
  );
}

const TONE = {
  ok: { hi: "हो गया", en: "Done" },
  ask: { hi: "सवाल", en: "Question" },
  info: { hi: "जवाब", en: "Answer" },
  warn: { hi: "ध्यान दें", en: "Please note" },
  error: { hi: "समझ नहीं आया", en: "Not understood" },
} as const;

const TONE_ICON = { ok: "check", ask: "mic", info: "info", warn: "alert", error: "alert" } as const;

export function TurnView({
  turn, hi, onPick, onSuggest, onSpeak,
}: { turn: Turn; hi: boolean; onPick: (c: Choice) => void; onSuggest: (s: string) => void; onSpeak: (text: string) => void }) {
  const r = turn.reply;
  return (
    <div className="turn">
      <div className="said" lang={hi ? "hi" : "en"}>{turn.said}</div>
      {!r ? (
        <div className="thinking" role="status" aria-label="Working on it"><i /><i /><i /></div>
      ) : (
        <div className={`answer ${r.tone} pop`} aria-live="polite">
          <div className="head">
            <Icon name={TONE_ICON[r.tone]} size={16} stroke={2.4} />
            {r.source === "ai" ? (hi ? "AI का जवाब" : "AI answer") : hi ? TONE[r.tone].hi : TONE[r.tone].en}
          </div>
          <div className="txt">{r.text}</div>

          {r.name && r.balance !== undefined && r.intent !== "DUES" && r.intent !== "ANSWER" && (
            <Link href={`/customer?name=${encodeURIComponent(r.name)}`} className="pill blue press" style={{ marginTop: 12 }}>
              {r.name} · {r.balance < 0 ? `${rupees(r.balance)} ${hi ? "एडवांस" : "advance"}` : `${rupees(r.balance)} ${hi ? "बाकी" : "due"}`}
              <Icon name="chevron" size={14} stroke={2.6} />
            </Link>
          )}

          {r.rows && r.rows.length > 0 && (
            <div className="inset" style={{ marginTop: 14, background: "var(--card-2)", boxShadow: "none" }}>
              {r.rows.slice(0, 6).map((x) => (
                <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="row press">
                  <Avatar name={x.name} size={36} />
                  <span className="grow t">{x.name}</span>
                  <span className="amt due">{rupees(x.balance)}</span>
                </Link>
              ))}
            </div>
          )}

          {(r.choices?.length || r.actions?.length) ? (
            <div className="cluster" style={{ marginTop: 14 }}>
              {r.choices?.map((c) => (
                <button key={c.label} type="button" className={`btn press ${c.kind === "cancel" ? "gray" : "primary"}`} onClick={() => onPick(c)}>{c.label}</button>
              ))}
              {r.actions?.map((a) =>
                a.href ? (
                  <a key={a.label} className="btn green press" href={a.href} target="_blank" rel="noopener noreferrer"><Icon name="wa" size={20} /> {a.label}</a>
                ) : (
                  <Link key={a.label} className="btn soft press" href={a.route ?? "/"}>{a.label}</Link>
                ),
              )}
            </div>
          ) : null}

          {r.suggestions?.length ? (
            <div className="chip-row" style={{ marginTop: 14 }}>
              {r.suggestions.map((s) => (
                <button key={s} type="button" className="chip soft press" onClick={() => onSuggest(s)}>{s}</button>
              ))}
            </div>
          ) : null}

          <button type="button" className="pill press" style={{ marginTop: 12, minHeight: 40, fontSize: 14 }} onClick={() => onSpeak(r.spoken ?? r.text)} aria-label={hi ? "फिर से सुनें" : "Read aloud"}>
            <Icon name="speaker" size={16} /> {hi ? "सुनें" : "Listen"}
          </button>
        </div>
      )}
    </div>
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
    <button type="button" onClick={toggle} className="pill blue press" aria-label="Play voice clip" title={state === "missing" ? "Clip is not on this device" : "Play voice clip"} style={{ opacity: state === "missing" ? 0.45 : 1, minWidth: 44, justifyContent: "center", padding: "0 12px" }}>
      <Icon name={state === "playing" ? "stop" : "play"} size={16} />
    </button>
  );
}

const KIND = {
  CREDIT: { hi: "उधार", en: "Credit", bg: "var(--red-fill)", icon: "rupee" },
  PAYMENT: { hi: "जमा", en: "Payment", bg: "var(--green-fill)", icon: "check" },
  REVERSAL: { hi: "हटाया", en: "Reversed", bg: "#8e8e93", icon: "undo" },
} as const;

export function EntryRow({ e, reversed, showName = true }: { e: LedgerEvent; reversed?: boolean; showName?: boolean }) {
  const { settings } = useStore();
  const hi = settings.lang === "hi-IN";
  const k = KIND[e.type];
  return (
    <div className="row">
      <span className="icon-bubble" style={{ background: k.bg }}><Icon name={k.icon} size={18} stroke={2.2} /></span>
      <span className="grow">
        <span className="t" style={{ display: "block", textDecoration: reversed ? "line-through" : "none", opacity: reversed ? 0.55 : 1 }}>
          {showName ? `${e.name} · ` : ""}{hi ? k.hi : k.en}
        </span>
        <span className="s" style={{ display: "block" }}>{whenShort(e.ts)}{e.items ? ` · ${e.items}` : ""}{reversed ? (hi ? " · हटाया गया" : " · reversed") : ""}</span>
      </span>
      <span className={`amt ${e.delta > 0 ? "due" : "paid"}`} style={{ opacity: reversed ? 0.5 : 1 }}>
        {e.delta > 0 ? "+" : "−"}₹{num(e.delta / 100)}
      </span>
      {e.clipHash && <ClipButton id={e.id} />}
    </div>
  );
}
