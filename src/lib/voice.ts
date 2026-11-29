// Speech-to-text behind a swappable interface + voice clip recorder with a live level meter.
import { sha256OfBytes } from "./sha256";
import type { ClipData } from "./assistant";

export interface SttHandlers {
  onStart(): void;
  onInterim(text: string): void;
  onFinal(alternatives: string[], confidence: number): void;
  onError(code: string): void;
  onEnd(): void;
}

/** Swap this for Whisper / Sarvam / Wispr / any cloud STT without touching the UI. */
export interface SttEngine {
  readonly name: string;
  isSupported(): boolean;
  start(lang: string, h: SttHandlers): void;
  stop(): void;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export class WebSpeechEngine implements SttEngine {
  readonly name = "Web Speech API";
  private rec: any = null;

  private ctor(): any {
    if (typeof window === "undefined") return null;
    const w = window as any;
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  }

  isSupported() {
    return !!this.ctor();
  }

  start(lang: string, h: SttHandlers) {
    const SR = this.ctor();
    if (!SR) return h.onError("unsupported");
    const rec = new SR();
    this.rec = rec;
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;
    rec.onstart = () => h.onStart();
    rec.onresult = (e: any) => {
      const r = e.results[e.results.length - 1];
      if (!r) return;
      h.onInterim(r[0].transcript);
      if (r.isFinal) h.onFinal(Array.from(r as ArrayLike<any>).map((a: any) => a.transcript as string), r[0].confidence ?? 1);
    };
    rec.onerror = (e: any) => {
      if (e.error !== "aborted") h.onError(e.error || "error");
    };
    rec.onend = () => h.onEnd();
    try {
      rec.start();
    } catch {
      h.onError("start-failed");
      h.onEnd();
    }
  }

  stop() {
    try {
      this.rec?.stop();
    } catch {
      /* ignore */
    }
  }
}

export const micAvailable = () =>
  typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && (typeof window === "undefined" || window.isSecureContext);

/** Records the mic to a data URL while STT runs, and reports a 0..1 loudness level. */
export class ClipRecorder {
  private rc: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  async start(onLevel: (n: number) => void): Promise<boolean> {
    if (!micAvailable() || typeof MediaRecorder === "undefined") return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = [];
      this.rc = new MediaRecorder(this.stream);
      this.rc.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.rc.start();
      try {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        this.ctx = new AC();
        const an = this.ctx.createAnalyser();
        an.fftSize = 256;
        this.ctx.createMediaStreamSource(this.stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        this.timer = setInterval(() => {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += (v - 128) * (v - 128);
          onLevel(Math.min(1, Math.sqrt(sum / buf.length) / 40));
        }, 70);
      } catch {
        /* level meter is optional */
      }
      return true;
    } catch {
      this.cleanup();
      return false;
    }
  }

  private cleanup() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** Stop and return the clip with its SHA-256 fingerprint (or null if nothing was recorded). */
  stop(): Promise<ClipData | null> {
    const rc = this.rc;
    this.rc = null;
    if (!rc || rc.state === "inactive") {
      this.cleanup();
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      rc.onstop = async () => {
        this.cleanup();
        try {
          const blob = new Blob(this.chunks, { type: rc.mimeType });
          if (!blob.size) return resolve(null);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const hash = await sha256OfBytes(bytes);
          const dataUrl: string = await new Promise((res, rej) => {
            const fr = new FileReader();
            fr.onload = () => res(fr.result as string);
            fr.onerror = () => rej(fr.error);
            fr.readAsDataURL(blob);
          });
          // hash must be of the exact bytes we store: re-decode is identical to `bytes`
          resolve({ dataUrl, hash });
        } catch {
          resolve(null);
        }
      };
      rc.stop();
    });
  }

  cancel() {
    const rc = this.rc;
    this.rc = null;
    try {
      if (rc && rc.state !== "inactive") rc.stop();
    } catch {
      /* ignore */
    }
    this.cleanup();
  }
}

// ---------- text to speech ----------
export interface SpeakOpts {
  /** voiceURI chosen in Settings; "" or undefined = pick the best voice automatically */
  voiceURI?: string;
  /** 0.7 (slow) .. 1.3 (fast) */
  rate?: number;
}

const synth = (): SpeechSynthesis | null => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

export const listVoices = (): SpeechSynthesisVoice[] => synth()?.getVoices() ?? [];

/** Resolves once the browser has loaded its voice list (Chrome loads it asynchronously). */
export function whenVoicesReady(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  if (s.getVoices().length) return Promise.resolve(s.getVoices());
  return new Promise((resolve) => {
    const done = () => {
      s.removeEventListener("voiceschanged", done);
      resolve(s.getVoices());
    };
    s.addEventListener("voiceschanged", done);
    setTimeout(done, timeoutMs);
  });
}

const GOOD_NAME = /natural|neural|online|enhanced|premium|siri|wavenet|google|microsoft|lekha|kalpana|swara|madhur|hemant|neerja|prabhat|rishi|veena/i;

/** Score a voice for a language: right language first, then quality hints (network/neural voices sound much better). */
export function voiceScore(v: SpeechSynthesisVoice, lang: string): number {
  const want = lang.toLowerCase();
  const have = v.lang.toLowerCase().replace("_", "-");
  let score = 0;
  if (have === want) score += 100;
  else if (have.slice(0, 2) === want.slice(0, 2)) score += 60;
  else if (want.startsWith("en") && have.startsWith("en")) score += 30;
  else return -1;
  if (GOOD_NAME.test(v.name)) score += 20;
  if (/natural|neural|online|enhanced|premium/i.test(v.name)) score += 15;
  if (!v.localService) score += 5;
  if (v.default) score += 1;
  return score;
}

export function bestVoice(lang: string, voiceURI?: string, voices: SpeechSynthesisVoice[] = listVoices()): SpeechSynthesisVoice | null {
  if (voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === voiceURI);
    if (chosen) return chosen;
  }
  let best: SpeechSynthesisVoice | null = null;
  let top = 0;
  for (const v of voices) {
    const sc = voiceScore(v, lang);
    if (sc > top) {
      top = sc;
      best = v;
    }
  }
  return best;
}

/** Voices that can speak this language (for the Settings picker), best first. */
export function voicesFor(lang: string, voices: SpeechSynthesisVoice[] = listVoices()): SpeechSynthesisVoice[] {
  const prefix = lang.slice(0, 2).toLowerCase();
  return voices.filter((v) => v.lang.toLowerCase().startsWith(prefix)).sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang));
}

/** Make a reply sound natural: say rupees, drop symbols and emoji, pause at separators. */
export function cleanForSpeech(text: string, lang: string): string {
  const rupee = lang.startsWith("hi") ? "रुपये" : "rupees";
  return text
    .replace(/₹\s?([\d,.]+)/g, (_m, n: string) => `${n.replace(/,/g, "")} ${rupee}`)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/[“”"]/g, "")
    .replace(/\s[·|]\s/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split into sentence-sized chunks: Chrome silently stops long utterances after ~15 seconds. */
export function chunkSpeech(text: string): string[] {
  const parts = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
  const out: string[] = [];
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    if (out.length && out[out.length - 1].length < 25) out[out.length - 1] += " " + t;
    else out.push(t);
  }
  return out;
}

let speakToken = 0;

export function speak(text: string, lang: string, opts: SpeakOpts = {}): Promise<void> {
  return new Promise((resolve) => {
    const s = synth();
    if (!s) return resolve();
    try {
      s.cancel();
      const token = ++speakToken;
      const chunks = chunkSpeech(cleanForSpeech(text, lang));
      const voice = bestVoice(lang, opts.voiceURI);
      const next = (i: number) => {
        if (token !== speakToken || i >= chunks.length) return resolve();
        const u = new SpeechSynthesisUtterance(chunks[i]);
        u.lang = voice?.lang ?? lang;
        if (voice) u.voice = voice;
        u.rate = Math.min(1.3, Math.max(0.7, opts.rate ?? 1));
        u.pitch = 1;
        u.onend = () => next(i + 1);
        u.onerror = () => resolve();
        s.speak(u);
      };
      next(0);
    } catch {
      resolve();
    }
  });
}

export function stopSpeaking() {
  speakToken++;
  try {
    synth()?.cancel();
  } catch {
    /* ignore */
  }
}
