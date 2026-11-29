"use client";
// Client-side store: ledger + settings in localStorage, voice clips in IndexedDB.
// All data stays in the browser. Nothing is sent anywhere.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ClipData, Lang, LedgerPort } from "./assistant";
import { allClips, clearClips, getClip, putClip } from "./clips";
import {
  makeEvent, verifyChain, type Customer, type EventInput, type LedgerData, type LedgerEvent, type VerifyResult,
} from "./ledger";
import { hashDataUrl } from "./sha256";
import { capName, nkey } from "./text";

const DATA_KEY = "kv-ledger-v2";
const SET_KEY = "kv-settings-v2";

export interface Settings {
  lang: Lang;
  speak: boolean;
  theme: "auto" | "light" | "dark";
  llmKey: string;
  onboarded: boolean;
  /** chosen text-to-speech voice ("" = best available) */
  voiceURI: string;
  /** speaking speed, 0.7 to 1.3 */
  rate: number;
  /** language the microphone listens in ("" = same as lang). Any Indian language code, e.g. ta-IN */
  speechLang: string;
  /** demo ledger was loaded automatically once; never auto-load again after "Clear demo data" */
  demoSeeded: boolean;
}
const DEFAULT_SETTINGS: Settings = { lang: "en-IN", speak: true, theme: "auto", llmKey: "", onboarded: false, voiceURI: "", rate: 1, speechLang: "", demoSeeded: false };
const EMPTY: LedgerData = { customers: [], events: [] };

interface StoreCtx {
  ready: boolean;
  data: LedgerData;
  settings: Settings;
  setSettings: (p: Partial<Settings>) => void;
  port: LedgerPort;
  setPhone: (name: string, phone: string) => void;
  addCustomer: (name: string) => boolean;
  loadDemo: () => Promise<void>;
  resetAll: () => Promise<void>;
  exportBackup: (includeClips: boolean) => Promise<string>;
  importBackup: (text: string) => Promise<{ ok: boolean; message: string }>;
  verify: () => Promise<VerifyResult>;
  getClip: (id: string) => Promise<string | null>;
}

const Ctx = createContext<StoreCtx | null>(null);

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}

function isEvent(e: unknown): e is LedgerEvent {
  const x = e as LedgerEvent;
  return !!x && typeof x.id === "string" && typeof x.name === "string" && typeof x.delta === "number" &&
    typeof x.hash === "string" && typeof x.prevHash === "string" && typeof x.ts === "number" &&
    ["CREDIT", "PAYMENT", "REVERSAL"].includes(x.type);
}

const norm = (e: LedgerEvent): LedgerEvent => ({
  ...e, items: e.items ?? "", transcript: e.transcript ?? "", clipHash: e.clipHash ?? "", reverses: e.reverses ?? "",
});

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<LedgerData>(EMPTY);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const dataRef = useRef<LedgerData>(EMPTY);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const commit = useCallback((next: LedgerData) => {
    dataRef.current = next;
    setData(next);
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(next));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        const j = JSON.parse(raw);
        if (Array.isArray(j.events) && Array.isArray(j.customers)) {
          const d: LedgerData = { customers: j.customers, events: j.events.filter(isEvent).map(norm), checkpoint: j.checkpoint };
          dataRef.current = d;
          setData(d);
        }
      }
      const s = localStorage.getItem(SET_KEY);
      if (s) setSettingsState({ ...DEFAULT_SETTINGS, ...JSON.parse(s) });
    } catch {
      /* corrupt storage: start clean */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    if (settings.theme === "auto") el.removeAttribute("data-theme");
    else el.setAttribute("data-theme", settings.theme);
    el.lang = settings.lang === "hi-IN" ? "hi" : "en";
  }, [settings.theme, settings.lang]);

  const setSettings = useCallback((p: Partial<Settings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(SET_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const addCustomer = useCallback((name: string) => {
    const n = capName(name);
    const d = dataRef.current;
    if (!n || d.customers.some((c) => nkey(c.name) === nkey(n))) return false;
    commit({ ...d, customers: [...d.customers, { name: n }] });
    return true;
  }, [commit]);

  const setPhone = useCallback((name: string, phone: string) => {
    const d = dataRef.current;
    const has = d.customers.some((c) => c.name === name);
    const customers: Customer[] = has
      ? d.customers.map((c) => (c.name === name ? { ...c, phone } : c))
      : [...d.customers, { name, phone }];
    commit({ ...d, customers });
  }, [commit]);

  /** Serialised so two quick entries can never fork the hash chain. */
  const addEvent = useCallback((input: EventInput, clip?: ClipData | null): Promise<LedgerEvent> => {
    const job = queue.current.then(async () => {
      const d = dataRef.current;
      const e = await makeEvent(d.events.at(-1), { ...input, clipHash: clip?.hash ?? input.clipHash ?? "" });
      if (clip) await putClip(e.id, clip.dataUrl);
      const customers = d.customers.some((c) => c.name === e.name) ? d.customers : [...d.customers, { name: e.name }];
      const events = [...d.events, e];
      commit({ customers, events, checkpoint: { count: events.length, hash: e.hash } });
      return e;
    });
    queue.current = job.catch(() => undefined);
    return job;
  }, [commit]);

  const port = useMemo<LedgerPort>(() => ({ data: () => dataRef.current, addEvent, addCustomer }), [addEvent, addCustomer]);

  const resetAll = useCallback(async () => {
    await queue.current;
    await clearClips();
    commit({ customers: [], events: [] });
  }, [commit]);

  const loadDemo = useCallback(async () => {
    await resetAll();
    const day = 86400000;
    const now = Date.now();
    const phones: Record<string, string> = { Ramesh: "9876500001", Rakesh: "9876500002", Sunita: "9876500003", Imran: "9876500004", Meena: "9876500005" };
    commit({ customers: Object.entries(phones).map(([name, phone]) => ({ name, phone })), events: [] });
    const rows: [string, "CREDIT" | "PAYMENT", number, string, number][] = [
      ["Ramesh", "CREDIT", 420, "atta, dal", 27],
      ["Sunita", "CREDIT", 260, "doodh, sabzi", 25],
      ["Ramesh", "PAYMENT", 420, "", 21],
      ["Meena", "CREDIT", 380, "chawal, tel", 19],
      ["Sunita", "PAYMENT", 260, "", 16],
      ["Meena", "PAYMENT", 380, "", 13],
      ["Rakesh", "CREDIT", 310, "sabun, chai", 11],
      ["Rakesh", "PAYMENT", 310, "", 9],
      ["Ramesh", "CREDIT", 740, "atta, tel, chawal", 6.2],
      ["Meena", "CREDIT", 300, "sabzi, doodh", 5.9],
      ["Rakesh", "CREDIT", 450, "chawal", 5.1],
      ["Sunita", "CREDIT", 520, "doodh, sabzi", 4.4],
      ["Meena", "PAYMENT", 300, "", 3.8],
      ["Ramesh", "PAYMENT", 200, "", 3.1],
      ["Imran", "CREDIT", 150, "chai patti", 2.2],
      ["Sunita", "PAYMENT", 200, "", 1.4],
    ];
    for (const [name, type, amt, items, ago] of rows) {
      await addEvent({
        name, type, delta: (type === "CREDIT" ? 1 : -1) * amt * 100, items,
        transcript: type === "CREDIT" ? `${name} ko ${amt} rupaye ka ${items} udhaar likh do` : `${name} ne ${amt} diye`,
        ts: Math.round(now - ago * day),
      });
    }
  }, [addEvent, commit, resetAll]);

  // First visit: an empty app looks dead, so load the demo ledger once. "Clear demo data" never re-seeds.
  useEffect(() => {
    if (!ready || settings.demoSeeded) return;
    const d = dataRef.current;
    setSettings({ demoSeeded: true });
    if (d.events.length === 0 && d.customers.length === 0) void loadDemo();
  }, [ready, settings.demoSeeded, setSettings, loadDemo]);

  const verify = useCallback(
    () =>
      verifyChain(dataRef.current.events, {
        checkpoint: dataRef.current.checkpoint,
        clipHashOf: async (id) => {
          const u = await getClip(id);
          return u ? hashDataUrl(u).catch(() => "unreadable") : null;
        },
      }),
    [],
  );

  const exportBackup = useCallback(async (includeClips: boolean) => {
    const d = dataRef.current;
    const clips = includeClips ? await allClips() : undefined;
    return JSON.stringify({ app: "khatavaani", version: 2, exportedAt: new Date().toISOString(), ...d, clips }, null, 2);
  }, []);

  const importBackup = useCallback(async (text: string) => {
    try {
      const j = JSON.parse(text);
      if (j.app !== "khatavaani" || !Array.isArray(j.events) || !Array.isArray(j.customers)) {
        return { ok: false, message: "This file is not a KhataVaani backup." };
      }
      if (!j.events.every(isEvent)) return { ok: false, message: "Backup has malformed entries. Nothing was imported." };
      await queue.current;
      await clearClips();
      const events = (j.events as LedgerEvent[]).map(norm);
      const clips = (j.clips ?? {}) as Record<string, string>;
      for (const [id, url] of Object.entries(clips)) if (typeof url === "string") await putClip(id, url);
      const customers: Customer[] = (j.customers as Customer[]).filter((c) => c && typeof c.name === "string");
      commit({ customers, events, checkpoint: events.length ? { count: events.length, hash: events[events.length - 1].hash } : undefined });
      const r = await verify();
      return { ok: true, message: `Imported ${events.length} entries. ${r.ok ? "Record verified." : "Warning: " + r.message}` };
    } catch {
      return { ok: false, message: "Could not read that file." };
    }
  }, [commit, verify]);

  const value: StoreCtx = {
    ready, data, settings, setSettings, port, setPhone, addCustomer, loadDemo, resetAll,
    exportBackup, importBackup, verify, getClip,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
