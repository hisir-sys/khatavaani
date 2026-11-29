"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { handleUtterance, type Choice, type ClipData, type Pending, type Reply } from "./assistant";
import { haptic } from "./format";
import { parseCommand, parseLoose } from "./parser";
import { fixSpeech } from "./lexicon";
import { useStore } from "./store";
import { norm } from "./text";
import { ClipRecorder, speak, stopSpeaking } from "./voice";
import { VoiceController, type VoiceErrorCode } from "./voiceController";
import { FAMILY_BANNER, NO_STT_FAMILIES, browserFamily, isAndroid, voiceMessage } from "./voiceEnv";
import { EXAMPLES } from "./examples";

export type Status = "idle" | "listening" | "thinking";

/** One exchange in the conversation: what the person said and what the app answered (null while thinking). */
export interface Turn {
  id: number;
  said: string;
  voice: boolean;
  reply: Reply | null;
}

let turnId = 0;

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", up);
    };
  }, []);
  return online;
}

export function useAssistant() {
  const { port, settings, data } = useStore();
  const online = useOnline();
  const [thread, setThread] = useState<Turn[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [level, setLevel] = useState(0);
  const [failures, setFailures] = useState(0);
  const [micNote, setMicNote] = useState("");
  const [draft, setDraft] = useState("");
  const [typedOpen, setTypedOpen] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [micOk, setMicOk] = useState(true);
  const [lastError, setLastError] = useState<VoiceErrorCode | "">("");
  const [demoRunning, setDemoRunning] = useState(false);
  const [flash, setFlash] = useState<"success" | "error" | null>(null);
  const flashT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doFlash = useCallback((k: "success" | "error") => {
    setFlash(k);
    if (flashT.current) clearTimeout(flashT.current);
    flashT.current = setTimeout(() => setFlash(null), k === "success" ? 1500 : 700);
  }, []);
  const demoStop = useRef(false);
  const lastSpeech = useRef<Promise<void>>(Promise.resolve());
  const noRecorder = useRef(false);

  const engine = useMemo(() => new VoiceController(), []);
  const recorder = useRef(new ClipRecorder());
  const pending = useRef<Pending | null>(null);
  const cfg = useRef({ lang: settings.lang, llmKey: settings.llmKey, speak: settings.speak, voiceURI: settings.voiceURI, rate: settings.rate, speechLang: settings.speechLang || settings.lang });
  cfg.current = { lang: settings.lang, llmKey: settings.llmKey, speak: settings.speak, voiceURI: settings.voiceURI, rate: settings.rate, speechLang: settings.speechLang || settings.lang };
  const customersRef = useRef(data.customers);
  customersRef.current = data.customers;

  useEffect(() => {
    // detected in an effect, never during render (Next.js prerenders this component on the server)
    const ua = navigator.userAgent;
    const fam = browserFamily(ua);
    setVoiceSupported(engine.supported && !NO_STT_FAMILIES.includes(fam));
    setMicOk(window.isSecureContext !== false);
    noRecorder.current = isAndroid(ua); // on Android, recognition only: a second mic stream can kill recognition
  }, [engine]);

  const hi = settings.lang === "hi-IN";
  const t = useCallback((h: string, e: string) => (cfg.current.lang === "hi-IN" ? h : e), []);

  const present = useCallback((r: Reply, fromVoice: boolean, id: number) => {
    pending.current = r.choices || r.free ? { choices: r.choices, free: r.free } : null;
    setThread((th) => th.map((x) => (x.id === id ? { ...x, reply: r } : x)));
    setStatus("idle");
    if (r.tone === "ok") { haptic(18); doFlash("success"); }
    if (r.tone === "error") {
      doFlash("error");
      if (fromVoice) setFailures((f) => f + 1);
    } else setFailures(0);
    if (cfg.current.speak) {
      setSpeaking(true);
      const p = speak(r.spoken ?? r.text, cfg.current.lang, { voiceURI: cfg.current.voiceURI, rate: cfg.current.rate }).then(() => setSpeaking(false));
      lastSpeech.current = p;
    } else lastSpeech.current = Promise.resolve();
  }, [doFlash]);

  const begin = useCallback((said: string, voice: boolean) => {
    const id = ++turnId;
    setThread((th) => [...th.slice(-7), { id, said, voice, reply: null }]);
    return id;
  }, []);

  const pickChoice = useCallback(async (c: Choice) => {
    pending.current = null;
    setStatus("thinking");
    const id = begin(c.label, false);
    try {
      present(await c.run(), false, id);
    } catch {
      present({ text: t("कुछ गड़बड़ हुई। कुछ सेव नहीं हुआ।", "Something went wrong. Nothing was saved."), tone: "error" }, false, id);
    }
  }, [present, t, begin]);

  const run = useCallback(async (raw: string, clip: ClipData | null, fromVoice: boolean) => {
    setHeard(raw);
    setStatus("thinking");
    const id = begin(raw, fromVoice);
    let r: Reply;
    try {
      r = await handleUtterance(raw, clip, { lang: cfg.current.lang, port, llmKey: cfg.current.llmKey || undefined }, pending.current);
    } catch {
      r = { text: t("कुछ गड़बड़ हुई। कुछ सेव नहीं हुआ।", "Something went wrong. Nothing was saved."), tone: "error", intent: "UNKNOWN" };
    }
    present(r, fromVoice, id);
  }, [port, t, present, begin]);

  const submitText = useCallback(async (text: string) => {
    const v = text.trim();
    if (!v) return;
    setDraft("");
    setMicNote("");
    await run(v, null, false);
  }, [run]);

  const handleHeard = useCallback(async (alts: string[], conf: number, clipP: Promise<ClipData | null>) => {
    const clip = await clipP;
    setLevel(0);
    const nm = (a: string) => fixSpeech(norm(a));
    const text = alts.find((a) => parseCommand(nm(a), customersRef.current)) ?? alts.find((a) => parseLoose(nm(a), customersRef.current)) ?? alts[0];
    // Phones often report a low or odd confidence even for a clear sentence. A complete command (intent + amount) is
    // trusted; entries still ask before creating a new customer and can be undone, so nothing is saved blindly.
    const p = parseCommand(nm(text), customersRef.current);
    const complete = !!p && (p.intent === "UNDO" || p.intent === "DUES" || p.intent === "BALANCE" || p.amount > 0);
    if (!complete && conf > 0 && conf < 0.45) {
      // not sure what was said: save nothing, put it in the box so the owner can fix it
      setDraft(text);
      setTypedOpen(true);
      setStatus("idle");
      setMicNote(t("पक्का नहीं हुआ। ठीक करके भेजें। कुछ सेव नहीं हुआ।", "Not sure I heard that right. Fix it and send. Nothing was saved."));
      setFailures((f) => f + 1);
      return;
    }
    setFailures(0);
    await run(text, clip, true);
  }, [run, t]);

  /** Must stay synchronous up to engine.start(): Chrome only allows the mic inside the tap. */
  const onMic = useCallback(() => {
    haptic(10);
    if (demoRunning) return;
    if (status === "listening") {
      engine.stop();
      return;
    }
    if (status === "thinking") return;
    stopSpeaking();
    let recStarted: Promise<boolean> | null = null;
    let heardAlts: string[] | null = null;
    let heardConf = 1;
    const started = engine.start(cfg.current.speechLang, {
      onState: (s) => {
        if (s === "listening") {
          setStatus("listening");
          setHeard("");
          setMicNote("");
        }
      },
      // the clip recorder is optional and only starts after the engine confirms it has the mic
      onAudioStart: () => {
        if (noRecorder.current) return;
        recStarted = recorder.current.start(setLevel);
      },
      onInterim: (x) => setHeard(x),
      onRetry: () => setMicNote(""),
      onResult: (r) => {
        heardAlts = r.alternatives;
        heardConf = r.confidence;
      },
      onError: (code) => {
        setLastError(code);
        doFlash("error");
        try { sessionStorage.setItem("kv-last-voice-error", code); } catch { /* ignore */ }
        setMicNote(voiceMessage(code, cfg.current.lang === "hi-IN"));
      },
      onEnd: () => {
        const clipP: Promise<ClipData | null> = (recStarted ?? Promise.resolve(false)).then(() => recorder.current.stop()).catch(() => null);
        if (heardAlts) {
          void handleHeard(heardAlts, heardConf, clipP);
          return;
        }
        void clipP.then(() => setLevel(0));
        setStatus("idle");
        setFailures((f) => f + 1);
      },
    });
    if (!started) setStatus("idle");
  }, [engine, status, handleHeard, demoRunning, doFlash]);

  /** Demo mode: the three example sentences go through the real parser and ledger, with typing animation and spoken replies. */
  const playDemo = useCallback(async () => {
    if (demoRunning) {
      demoStop.current = true;
      return;
    }
    demoStop.current = false;
    setDemoRunning(true);
    setMicNote("");
    stopSpeaking();
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    try {
      for (const ex of EXAMPLES) {
        if (demoStop.current) break;
        setStatus("listening");
        setHeard("");
        for (let i = 1; i <= ex.text.length && !demoStop.current; i++) {
          setHeard(ex.text.slice(0, i));
          await wait(34);
        }
        if (demoStop.current) break;
        await wait(350);
        await run(ex.text, null, false);
        await lastSpeech.current;
        const confirm = pending.current?.choices?.find((c) => c.kind !== "cancel");
        if (confirm && !demoStop.current) {
          await wait(900);
          await pickChoice(confirm);
          await lastSpeech.current;
        }
        await wait(900);
      }
    } finally {
      setStatus("idle");
      setHeard("");
      setDemoRunning(false);
      demoStop.current = false;
    }
  }, [demoRunning, run, pickChoice]);

  useEffect(() => {
    // no recorder (Android, or demo): drive the waveform with a gentle synthetic level
    if (status !== "listening" || !(noRecorder.current || demoRunning)) return;
    const i = setInterval(() => setLevel(0.25 + Math.random() * 0.4), 120);
    return () => clearInterval(i);
  }, [status, demoRunning]);

  useEffect(() => () => { recorder.current.cancel(); engine.abort(); }, [engine]);

  const showTyped = typedOpen || failures >= 2 || !voiceSupported || !micOk || !online;
  const voiceBlocked = !voiceSupported || !micOk;

  return {
    thread, speaking, heard, status, level, micNote, draft, setDraft, submitText, onMic, hi, pickChoice,
    showTyped, typedOpen, setTypedOpen, failures, online, voiceBlocked, voiceSupported, micOk, lastError, demoRunning, playDemo, flash,
    familyBanner: voiceSupported ? "" : (cfg.current.lang === "hi-IN" ? FAMILY_BANNER.hi : FAMILY_BANNER.en),
    clearThread: () => { setThread([]); pending.current = null; stopSpeaking(); setSpeaking(false); },
    stopTalking: () => { stopSpeaking(); setSpeaking(false); },
  };
}
