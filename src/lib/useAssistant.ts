"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { handleUtterance, type Choice, type ClipData, type Pending, type Reply } from "./assistant";
import { haptic } from "./format";
import { parseCommand } from "./parser";
import { useStore } from "./store";
import { norm } from "./text";
import { ClipRecorder, WebSpeechEngine, micAvailable, speak, stopSpeaking } from "./voice";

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

  const engine = useMemo(() => new WebSpeechEngine(), []);
  const recorder = useRef(new ClipRecorder());
  const pending = useRef<Pending | null>(null);
  const cfg = useRef({ lang: settings.lang, llmKey: settings.llmKey, speak: settings.speak, voiceURI: settings.voiceURI, rate: settings.rate });
  cfg.current = { lang: settings.lang, llmKey: settings.llmKey, speak: settings.speak, voiceURI: settings.voiceURI, rate: settings.rate };
  const customersRef = useRef(data.customers);
  customersRef.current = data.customers;

  useEffect(() => {
    setVoiceSupported(engine.isSupported());
    setMicOk(micAvailable());
  }, [engine]);

  const hi = settings.lang === "hi-IN";
  const t = useCallback((h: string, e: string) => (cfg.current.lang === "hi-IN" ? h : e), []);

  const present = useCallback((r: Reply, fromVoice: boolean, id: number) => {
    pending.current = r.choices || r.free ? { choices: r.choices, free: r.free } : null;
    setThread((th) => th.map((x) => (x.id === id ? { ...x, reply: r } : x)));
    setStatus("idle");
    if (r.tone === "ok") haptic(18);
    if (r.tone === "error") {
      if (fromVoice) setFailures((f) => f + 1);
    } else setFailures(0);
    if (cfg.current.speak) {
      setSpeaking(true);
      void speak(r.spoken ?? r.text, cfg.current.lang, { voiceURI: cfg.current.voiceURI, rate: cfg.current.rate }).then(() => setSpeaking(false));
    }
  }, []);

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

  const onMic = useCallback(async () => {
    haptic(10);
    if (status === "listening") {
      engine.stop();
      return;
    }
    if (status === "thinking") return;
    if (!engine.isSupported()) {
      setMicNote(t("इस ब्राउज़र में आवाज़ नहीं चलती। Chrome खोलें, या नीचे टाइप करें।", "Voice input is not available in this browser. Use Chrome, or type below."));
      setFailures(2);
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setMicNote(t("माइक के लिए https या localhost चाहिए। नीचे टाइप करें।", "The microphone needs https or localhost. Type below instead."));
      setFailures(2);
      return;
    }
    stopSpeaking();
    let alts: string[] = [];
    let conf = 1;
    let err = "";
    const rec = recorder.current.start(setLevel);
    engine.start(cfg.current.lang, {
      onStart: () => {
        setStatus("listening");
        setHeard("");
        setMicNote("");
      },
      onInterim: (x) => setHeard(x),
      onFinal: (a, c) => {
        alts = a;
        conf = c;
      },
      onError: (code) => {
        err = code;
        setMicNote(
          code === "network" ? t("इंटरनेट नहीं है। नीचे टाइप करें।", "No internet. Type below instead.")
          : code === "not-allowed" || code === "service-not-allowed" ? t("माइक की अनुमति दें, या नीचे टाइप करें।", "Allow the microphone, or type below.")
          : code === "audio-capture" ? t("माइक नहीं मिला।", "No microphone found.")
          : code === "no-speech" ? t("कुछ सुनाई नहीं दिया। फिर से बोलिए।", "I did not hear anything. Try again.")
          : t("सुनाई नहीं दिया, फिर से बोलिए।", "Could not hear that. Try again."),
        );
      },
      onEnd: async () => {
        await rec;
        const clip = await recorder.current.stop();
        setLevel(0);
        if (err) {
          setStatus("idle");
          setFailures((f) => f + (err === "network" || err === "not-allowed" ? 2 : 1));
          return;
        }
        if (!alts.length) {
          setStatus("idle");
          setMicNote(t("कुछ सुनाई नहीं दिया। फिर से बोलिए।", "I did not hear anything. Try again."));
          setFailures((f) => f + 1);
          return;
        }
        const text = alts.find((a) => parseCommand(norm(a), customersRef.current)) ?? alts[0];
        if (conf > 0 && conf < 0.55) {
          // not sure what was said: save nothing, let the owner fix it
          setDraft(text);
          setTypedOpen(true);
          setStatus("idle");
          setMicNote(t("पक्का नहीं हुआ। ठीक करके भेजें। कुछ सेव नहीं हुआ।", "Not sure I heard that right. Fix it and send. Nothing was saved."));
          setFailures((f) => f + 1);
          return;
        }
        await run(text, clip, true);
      },
    });
  }, [engine, run, status, t]);

  useEffect(() => () => { recorder.current.cancel(); engine.stop(); }, [engine]);

  const showTyped = typedOpen || failures >= 2 || !voiceSupported || !micOk || !online;
  const voiceBlocked = !voiceSupported || !micOk;

  return {
    thread, speaking, heard, status, level, micNote, draft, setDraft, submitText, onMic, hi, pickChoice,
    showTyped, typedOpen, setTypedOpen, failures, online, voiceBlocked, voiceSupported, micOk,
    clearThread: () => { setThread([]); pending.current = null; stopSpeaking(); setSpeaking(false); },
    stopTalking: () => { stopSpeaking(); setSpeaking(false); },
  };
}
