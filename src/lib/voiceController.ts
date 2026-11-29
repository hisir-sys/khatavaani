// One controller for speech recognition: idle -> listening -> result | error.
// No React, no DOM access at import time, so it can be unit-tested with a mocked SpeechRecognition.
//
// Rules it enforces (see tests/voice-controller.test.ts):
//  - recognition.start() is called synchronously inside start(), which the UI calls straight from the click handler
//  - a fresh recognition instance per tap, a second tap stops, a double start is ignored (never InvalidStateError)
//  - stop after ~1.5 s of silence once something was heard
//  - retry once on "no-speech", retry once with en-IN on "language-not-supported"
//  - every error becomes a VoiceErrorCode the UI can turn into a message

export type VoiceState = "idle" | "listening" | "result" | "error";

export type VoiceErrorCode =
  | "not-allowed" | "service-not-allowed" | "audio-capture" | "network" | "no-speech"
  | "language-not-supported" | "aborted" | "unsupported" | "insecure" | "start-failed" | "unknown";

export interface VoiceResult {
  alternatives: string[];
  confidence: number;
  lang: string;
}

export interface VoiceCallbacks {
  onState?(s: VoiceState): void;
  /** fires on the browser's "audiostart": the safe moment to start the optional clip recorder */
  onAudioStart?(): void;
  onInterim?(text: string): void;
  onResult?(r: VoiceResult): void;
  onError?(code: VoiceErrorCode, raw: string): void;
  /** a silent retry is happening (no-speech, or fallback language) */
  onRetry?(why: "no-speech" | "language", lang: string): void;
  /** always fires once at the very end, after result or error */
  onEnd?(): void;
}

export const SILENCE_MS = 1500;
export const FALLBACK_LANG = "en-IN";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ctor = new () => any;

export const defaultCtor = (): Ctor | null => {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

const KNOWN: VoiceErrorCode[] = [
  "not-allowed", "service-not-allowed", "audio-capture", "network", "no-speech", "language-not-supported", "aborted",
];
export const toCode = (raw: string): VoiceErrorCode => ((KNOWN as string[]).includes(raw) ? (raw as VoiceErrorCode) : "unknown");

export class VoiceController {
  private _state: VoiceState = "idle";
  private rec: any = null;
  private cb: VoiceCallbacks = {};
  private lang = "en-IN";
  private heard: VoiceResult | null = null;
  private lastInterim = "";
  private error: { code: VoiceErrorCode; raw: string } | null = null;
  private retry: { why: "no-speech" | "language"; lang: string } | null = null;
  private noSpeechRetried = false;
  private langRetried = false;
  private stopping = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ended = false;

  constructor(private getCtor: () => Ctor | null = defaultCtor) {}

  get state() {
    return this._state;
  }
  get supported() {
    return !!this.getCtor();
  }

  private set(s: VoiceState) {
    if (this._state === s) return;
    this._state = s;
    this.cb.onState?.(s);
  }

  /** Call this synchronously from the click handler. Returns false if it did not start. */
  start(lang: string, cb: VoiceCallbacks): boolean {
    if (this._state === "listening") return false; // double start guard
    const secure = typeof window === "undefined" ? true : window.isSecureContext !== false;
    this.cb = cb;
    this.heard = null;
    this.lastInterim = "";
    this.error = null;
    this.retry = null;
    this.noSpeechRetried = false;
    this.langRetried = false;
    this.stopping = false;
    this.ended = false;
    if (!this.getCtor()) return this.fail("unsupported", "unsupported");
    if (!secure) return this.fail("insecure", "insecure");
    this.lang = lang;
    return this.open(lang);
  }

  private fail(code: VoiceErrorCode, raw: string): boolean {
    this.error = { code, raw };
    this.set("error");
    this.cb.onError?.(code, raw);
    this.finish();
    return false;
  }

  private open(lang: string): boolean {
    const Ctor = this.getCtor()!;
    this.clearTimer();
    this.killRec();
    const rec = new Ctor();
    this.rec = rec;
    this.lang = lang;
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;
    rec.onstart = () => this.set("listening");
    rec.onaudiostart = () => this.cb.onAudioStart?.();
    rec.onresult = (e: any) => this.onResult(rec, e);
    rec.onerror = (e: any) => this.onError(rec, String(e?.error ?? "unknown"));
    rec.onend = () => this.onEnd(rec);
    try {
      rec.start(); // synchronous, still inside the user's tap
    } catch {
      this.killRec();
      return this.fail("start-failed", "InvalidStateError");
    }
    this.set("listening");
    return true;
  }

  private onResult(rec: any, e: any) {
    if (rec !== this.rec) return;
    const r = e.results?.[e.results.length - 1];
    if (!r) return;
    const text = String(r[0]?.transcript ?? "");
    this.lastInterim = text;
    this.cb.onInterim?.(text);
    if (r.isFinal) {
      const alts = Array.from(r as ArrayLike<any>).map((a: any) => String(a.transcript));
      this.heard = { alternatives: alts, confidence: r[0]?.confidence ?? 1, lang: this.lang };
      this.clearTimer();
      this.stop();
    } else {
      // silence watchdog: restarted on every partial result
      this.clearTimer();
      if (text.trim()) this.timer = setTimeout(() => this.stop(), SILENCE_MS);
    }
  }

  private onError(rec: any, raw: string) {
    if (rec !== this.rec) return;
    const code = toCode(raw);
    if (code === "aborted") return; // caused by our own stop/abort
    if (code === "no-speech" && !this.noSpeechRetried) {
      this.noSpeechRetried = true;
      this.retry = { why: "no-speech", lang: this.lang };
      return;
    }
    if (code === "language-not-supported" && !this.langRetried && this.lang !== FALLBACK_LANG) {
      this.langRetried = true;
      this.retry = { why: "language", lang: FALLBACK_LANG };
      return;
    }
    this.error = { code, raw };
  }

  private onEnd(rec: any) {
    if (rec !== this.rec) return;
    this.clearTimer();
    this.rec = null;
    if (this.stopping && !this.heard && this.lastInterim.trim()) {
      // stopped by the silence watchdog or a second tap before a final result: use what we heard
      this.heard = { alternatives: [this.lastInterim], confidence: 0.8, lang: this.lang };
    }
    if (this.retry && !this.heard && !this.stopping) {
      const r = this.retry;
      this.retry = null;
      this.cb.onRetry?.(r.why, r.lang);
      if (this.open(r.lang)) return;
      return;
    }
    if (this.heard) {
      this.set("result");
      this.cb.onResult?.(this.heard);
      return this.finish();
    }
    if (this.error) {
      this.set("error");
      this.cb.onError?.(this.error.code, this.error.raw);
      return this.finish();
    }
    if (this.stopping) {
      // the person tapped stop without saying anything
      this.set("idle");
      return this.finish();
    }
    if (!this.noSpeechRetried) {
      // ended with no result and no error: treat as silence, try once more
      this.noSpeechRetried = true;
      this.cb.onRetry?.("no-speech", this.lang);
      this.stopping = false;
      if (this.open(this.lang)) return;
      return;
    }
    this.error = { code: "no-speech", raw: "no-speech" };
    this.set("error");
    this.cb.onError?.("no-speech", "no-speech");
    this.finish();
  }

  private finish() {
    if (this.ended) return;
    this.ended = true;
    this.cb.onEnd?.();
  }

  /** Second tap: ask the engine to finish and return what it has. */
  stop() {
    if (!this.rec) return;
    this.stopping = true;
    this.clearTimer();
    try {
      this.rec.stop();
    } catch {
      /* already stopped */
    }
  }

  /** Throw everything away (unmount, navigation). No callbacks fire. */
  abort() {
    this.clearTimer();
    this.cb = {};
    this.killRec();
    this._state = "idle";
  }

  reset() {
    if (this._state === "result" || this._state === "error") this.set("idle");
  }

  private killRec() {
    const r = this.rec;
    this.rec = null;
    if (!r) return;
    r.onstart = r.onaudiostart = r.onresult = r.onerror = r.onend = null;
    try {
      r.abort();
    } catch {
      /* ignore */
    }
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
