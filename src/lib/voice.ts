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

export function speak(text: string, lang: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch {
    /* ignore */
  }
}

export function stopSpeaking() {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}
