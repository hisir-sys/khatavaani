import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_LANG, SILENCE_MS, VoiceController, type VoiceErrorCode } from "../src/lib/voiceController";
import { VOICE_MESSAGES, browserFamily } from "../src/lib/voiceEnv";

/* eslint-disable @typescript-eslint/no-explicit-any */
class MockRec {
  static all: MockRec[] = [];
  static throwOnStart = false;
  lang = "";
  started = false;
  stopped = false;
  aborted = false;
  onstart: any; onaudiostart: any; onresult: any; onerror: any; onend: any;
  constructor() { MockRec.all.push(this); }
  start() {
    if (MockRec.throwOnStart) throw new DOMException("already started", "InvalidStateError");
    this.started = true;
  }
  stop() { this.stopped = true; queueMicrotask(() => this.onend?.()); }
  abort() { this.aborted = true; }
  // helpers
  open() { this.onstart?.(); this.onaudiostart?.(); }
  say(text: string, final = false, confidence = 0.9) {
    const alt: any = { transcript: text, confidence };
    const res: any = [alt]; res.isFinal = final;
    this.onresult?.({ results: [res] });
  }
  fail(code: string) { this.onerror?.({ error: code }); this.onend?.(); }
}
const last = () => MockRec.all[MockRec.all.length - 1];
const make = () => new VoiceController(() => MockRec as any);
const flush = () => Promise.resolve();

beforeEach(() => {
  MockRec.all = [];
  MockRec.throwOnStart = false;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

function run(lang = "hi-IN") {
  const v = make();
  const ev: string[] = [];
  const out: any = { codes: [] as VoiceErrorCode[], results: [] as any[], interim: [] as string[], retries: [] as string[] };
  const ok = v.start(lang, {
    onState: (s) => ev.push(s),
    onAudioStart: () => ev.push("audio"),
    onInterim: (t) => out.interim.push(t),
    onResult: (r) => out.results.push(r),
    onError: (c) => out.codes.push(c),
    onRetry: (why, l) => out.retries.push(`${why}:${l}`),
    onEnd: () => ev.push("end"),
  });
  return { v, ev, out, ok };
}

describe("VoiceController: start", () => {
  it("V01 calls recognition.start() synchronously inside start()", () => {
    const { ok } = run();
    expect(ok).toBe(true);
    expect(last().started).toBe(true);
    expect(last().lang).toBe("hi-IN");
  });
  it("V02 a fresh instance per tap", () => {
    const { v } = run();
    last().open(); last().say("ramesh", true);
    return flush().then(() => {
      v.start("hi-IN", {});
      expect(MockRec.all.length).toBe(2);
    });
  });
  it("V03 double start while listening is ignored", () => {
    const { v } = run();
    expect(v.start("hi-IN", {})).toBe(false);
    expect(MockRec.all.length).toBe(1);
  });
  it("V04 InvalidStateError on start becomes start-failed, no crash", () => {
    MockRec.throwOnStart = true;
    const { out, ok, v } = run();
    expect(ok).toBe(false);
    expect(out.codes).toEqual(["start-failed"]);
    expect(v.state).toBe("error");
  });
  it("V05 no SpeechRecognition at all -> unsupported", () => {
    const v = new VoiceController(() => null);
    const codes: string[] = [];
    expect(v.start("hi-IN", { onError: (c) => codes.push(c) })).toBe(false);
    expect(codes).toEqual(["unsupported"]);
  });
  it("V06 audiostart event is reported so the recorder can start after it", () => {
    const { ev } = run();
    last().open();
    expect(ev).toContain("audio");
    expect(ev.indexOf("audio")).toBeGreaterThan(ev.indexOf("listening"));
  });
});

describe("VoiceController: results", () => {
  it("V07 final result -> result state with alternatives and confidence", async () => {
    const { v, out, ev } = run();
    last().open(); last().say("ramesh ne", false); last().say("ramesh ne 300 diye", true, 0.93);
    await flush();
    expect(v.state).toBe("result");
    expect(out.results[0]).toMatchObject({ alternatives: ["ramesh ne 300 diye"], confidence: 0.93, lang: "hi-IN" });
    expect(ev.at(-1)).toBe("end");
  });
  it("V08 interim text is streamed", () => {
    const { out } = run();
    last().open(); last().say("rame"); last().say("ramesh");
    expect(out.interim).toEqual(["rame", "ramesh"]);
  });
  it("V09 stops after about 1.5 s of silence and keeps what was heard", async () => {
    const { v, out } = run();
    last().open(); last().say("ramesh ne 300 diye");
    expect(last().stopped).toBe(false);
    vi.advanceTimersByTime(SILENCE_MS + 10);
    expect(last().stopped).toBe(true);
    await flush();
    expect(v.state).toBe("result");
    expect(out.results[0].alternatives[0]).toBe("ramesh ne 300 diye");
  });
  it("V10 new partial text restarts the silence timer", () => {
    run();
    last().open(); last().say("ramesh");
    vi.advanceTimersByTime(SILENCE_MS - 200);
    last().say("ramesh ne");
    vi.advanceTimersByTime(SILENCE_MS - 200);
    expect(last().stopped).toBe(false);
  });
  it("V11 second tap stops listening and returns the partial text", async () => {
    const { v, out } = run();
    last().open(); last().say("sunita ne 200");
    v.stop();
    await flush();
    expect(out.results[0].alternatives[0]).toBe("sunita ne 200");
  });
  it("V12 second tap with nothing said goes back to idle without an error", async () => {
    const { v, out } = run();
    last().open();
    v.stop();
    await flush();
    expect(v.state).toBe("idle");
    expect(out.codes).toEqual([]);
  });
});

describe("VoiceController: every error code is reported", () => {
  const terminal: VoiceErrorCode[] = ["not-allowed", "service-not-allowed", "audio-capture", "network", "unknown"];
  for (const code of terminal) {
    it(`V13 ${code} -> error state with that code`, () => {
      const { v, out, ev } = run();
      last().open();
      last().fail(code);
      expect(out.codes).toEqual([code]);
      expect(v.state).toBe("error");
      expect(ev.at(-1)).toBe("end");
    });
  }
  it("V14 an unrecognised engine error string maps to unknown", () => {
    const { out } = run();
    last().open(); last().fail("something-new");
    expect(out.codes).toEqual(["unknown"]);
  });
  it("V15 'aborted' is ignored (caused by our own stop)", () => {
    const { out, v } = run();
    last().open();
    last().onerror({ error: "aborted" });
    expect(out.codes).toEqual([]);
    expect(v.state).toBe("listening");
  });
});

describe("VoiceController: automatic retries", () => {
  it("V16 no-speech retries once, then reports no-speech", () => {
    const { out, v } = run();
    last().open(); last().fail("no-speech");
    expect(MockRec.all.length).toBe(2);
    expect(out.retries).toEqual(["no-speech:hi-IN"]);
    expect(v.state).toBe("listening");
    last().open(); last().fail("no-speech");
    expect(MockRec.all.length).toBe(2);
    expect(out.codes).toEqual(["no-speech"]);
    expect(v.state).toBe("error");
  });
  it("V17 no-speech retry still succeeds if the second try hears something", async () => {
    const { out } = run();
    last().open(); last().fail("no-speech");
    last().open(); last().say("imran ko 150 udhaar", true);
    await flush();
    expect(out.results[0].alternatives[0]).toBe("imran ko 150 udhaar");
    expect(out.codes).toEqual([]);
  });
  it("V18 language-not-supported retries once with en-IN", () => {
    const { out } = run("hi-IN");
    last().open(); last().fail("language-not-supported");
    expect(MockRec.all.length).toBe(2);
    expect(last().lang).toBe(FALLBACK_LANG);
    expect(out.retries).toEqual([`language:${FALLBACK_LANG}`]);
  });
  it("V19 language-not-supported twice reports the error", () => {
    const { out } = run("hi-IN");
    last().open(); last().fail("language-not-supported");
    last().open(); last().fail("language-not-supported");
    expect(out.codes).toEqual(["language-not-supported"]);
  });
  it("V20 en-IN itself failing language-not-supported is not retried forever", () => {
    const { out } = run("en-IN");
    last().open(); last().fail("language-not-supported");
    expect(MockRec.all.length).toBe(1);
    expect(out.codes).toEqual(["language-not-supported"]);
  });
  it("V21 engine ends with no result and no error: treated as silence, retried once", () => {
    const { out } = run();
    last().open(); last().onend();
    expect(MockRec.all.length).toBe(2);
    last().open(); last().onend();
    expect(out.codes).toEqual(["no-speech"]);
  });
});

describe("VoiceController: lifecycle", () => {
  it("V22 abort() kills the engine and fires no callbacks", () => {
    const { v, out } = run();
    const r = last();
    r.open();
    v.abort();
    expect(r.aborted).toBe(true);
    expect(out.codes).toEqual([]);
    expect(v.state).toBe("idle");
  });
  it("V23 events from an old instance are ignored after a new start", async () => {
    const { v } = run();
    const old = last();
    old.open(); old.say("a", true);
    await flush();
    const out2: string[] = [];
    v.start("hi-IN", { onInterim: (t) => out2.push(t) });
    old.onresult?.({ results: [Object.assign([{ transcript: "stale", confidence: 1 }], { isFinal: true })] });
    expect(out2).toEqual([]);
  });
  it("V24 can start again after an error", () => {
    const { v } = run();
    last().open(); last().fail("network");
    expect(v.start("hi-IN", {})).toBe(true);
    expect(MockRec.all.length).toBe(2);
  });
});

describe("voiceEnv", () => {
  it("V25 every error code has an English and a Hindi message with a next step", () => {
    for (const [code, m] of Object.entries(VOICE_MESSAGES)) {
      expect(m.en.length, code).toBeGreaterThan(15);
      expect(m.hi.length, code).toBeGreaterThan(8);
    }
  });
  it("V26 detects browser families", () => {
    expect(browserFamily("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36")).toBe("chrome-android");
    expect(browserFamily("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36")).toBe("chrome-desktop");
    expect(browserFamily("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0")).toBe("edge");
    expect(browserFamily("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605 CriOS/130 Mobile/15E148 Safari/604.1")).toBe("ios-chrome");
    expect(browserFamily("Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0")).toBe("firefox");
    expect(browserFamily("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 Instagram 300.0")).toBe("in-app");
    expect(browserFamily("Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Safari/604.1")).toBe("safari");
  });
});
