"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { VoiceController, defaultCtor } from "@/lib/voiceController";
import { browserFamily, voiceMessage, type BrowserFamily } from "@/lib/voiceEnv";
import { Icon } from "./ui";

interface Info {
  secure: boolean;
  sr: boolean;
  perm: string;
  family: BrowserFamily;
  lastError: string;
}

/** Debug panel for the microphone: what the browser offers, what failed last, and a live test. */
export function VoiceCheck({ open = true }: { open?: boolean }) {
  const { settings } = useStore();
  const hi = settings.lang === "hi-IN";
  const [info, setInfo] = useState<Info | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<VoiceController | null>(null);
  const lang = settings.speechLang || settings.lang;

  async function refresh() {
    let perm = "unknown";
    try {
      const st = await navigator.permissions?.query({ name: "microphone" as PermissionName });
      if (st) perm = st.state;
    } catch {
      perm = "not reported by this browser";
    }
    let lastError = "none";
    try { lastError = sessionStorage.getItem("kv-last-voice-error") || "none"; } catch { /* ignore */ }
    setInfo({
      secure: window.isSecureContext,
      sr: !!defaultCtor(),
      perm,
      family: browserFamily(navigator.userAgent),
      lastError,
    });
  }
  useEffect(() => {
    void refresh();
    return () => ctl.current?.abort();
  }, []);

  function test() {
    // synchronous inside the click, like the real mic button
    ctl.current?.abort();
    const v = new VoiceController();
    ctl.current = v;
    setLog([`Listening in ${lang}… say something`]);
    setBusy(true);
    const add = (l: string) => setLog((x) => [...x.slice(-5), l]);
    v.start(lang, {
      onAudioStart: () => add("audio started"),
      onInterim: (t) => add(`interim: ${t}`),
      onRetry: (why, l) => add(`retrying (${why}) in ${l}`),
      onResult: (r) => add(`FINAL: ${r.alternatives[0]}  (confidence ${r.confidence.toFixed(2)})`),
      onError: (code, raw) => {
        add(`ERROR: ${code} (${raw})`);
        add(voiceMessage(code, hi));
        try { sessionStorage.setItem("kv-last-voice-error", code); } catch { /* ignore */ }
      },
      onEnd: () => { setBusy(false); void refresh(); },
    });
  }

  if (!open) return null;
  const ok = (b: boolean) => <b style={{ color: b ? "var(--green)" : "var(--red)" }}>{b ? "yes" : "NO"}</b>;
  return (
    <div className="row" style={{ display: "block" }} aria-label="Voice check">
      <div className="t" style={{ marginBottom: 8 }}>{hi ? "आवाज़ जाँच" : "Voice check"}</div>
      {info && (
        <dl className="kv">
          <dt>Secure context (https)</dt><dd>{ok(info.secure)}</dd>
          <dt>SpeechRecognition available</dt><dd>{ok(info.sr)}</dd>
          <dt>Microphone permission</dt><dd><b>{info.perm}</b></dd>
          <dt>Browser</dt><dd><b>{info.family}</b></dd>
          <dt>Listening language</dt><dd><b>{lang}</b></dd>
          <dt>Last error</dt><dd><b>{info.lastError}</b></dd>
        </dl>
      )}
      <button type="button" className="btn small press" onClick={test} disabled={busy} style={{ marginTop: 10 }}>
        <Icon name="mic" size={18} /> {busy ? (hi ? "सुन रहा हूँ…" : "Listening…") : hi ? "टेस्ट" : "Test"}
      </button>
      {log.length > 0 && <pre className="vlog" aria-live="polite">{log.join("\n")}</pre>}
    </div>
  );
}
