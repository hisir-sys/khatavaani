"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bi, GlassSurface, Icon } from "@/components/ui";
import { useStore } from "@/lib/store";
import { useOnline } from "@/lib/useAssistant";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Settings() {
  const { settings, setSettings, data, exportBackup, importBackup, loadDemo, resetAll } = useStore();
  const online = useOnline();
  const file = useRef<HTMLInputElement>(null);
  const [withClips, setWithClips] = useState(true);
  const [msg, setMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [installEvt, setInstallEvt] = useState<any>(null);
  const [keyDraft, setKeyDraft] = useState("");

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  async function doExport() {
    const json = await exportBackup(withClips);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `khatavaani-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg(`Backup saved (${data.events.length} entries${withClips ? ", with voice clips" : ""}).`);
  }

  async function doImport(f?: File) {
    if (!f) return;
    const r = await importBackup(await f.text());
    setMsg(r.message);
    if (file.current) file.current.value = "";
  }

  const Row = ({ title, sub, children }: { title: React.ReactNode; sub?: string; children?: React.ReactNode }) => (
    <div className="row">
      <span className="grow"><span className="t" style={{ display: "block" }}>{title}</span>{sub && <span className="s" style={{ display: "block" }}>{sub}</span>}</span>
      {children}
    </div>
  );

  return (
    <div className="stack">
      <header className="top">
        <div><h1 className="large-title">सेटिंग</h1><div className="subtitle">Settings</div></div>
      </header>

      <div className="section-h" style={{ marginTop: 0 }}>आवाज़ · Voice</div>
      <div className="inset">
        <div className="row" style={{ display: "block" }}>
          <div className="t" style={{ marginBottom: 8 }}><Bi hi="भाषा" en="Language (listening + replies)" /></div>
          <div className="seg" role="group" aria-label="Language">
            <button type="button" aria-pressed={settings.lang === "hi-IN"} onClick={() => setSettings({ lang: "hi-IN" })}>हिन्दी · hi-IN</button>
            <button type="button" aria-pressed={settings.lang === "en-IN"} onClick={() => setSettings({ lang: "en-IN" })}>English · en-IN</button>
          </div>
        </div>
        <Row title={<Bi hi="जवाब बोलकर सुनाएँ" en="Speak replies aloud" />}>
          <button type="button" className="switch" role="switch" aria-checked={settings.speak} aria-label="Speak replies" onClick={() => setSettings({ speak: !settings.speak })} />
        </Row>
      </div>

      <div className="section-h">दिखावट · Appearance</div>
      <div className="inset">
        <div className="row" style={{ display: "block" }}>
          <div className="seg" role="group" aria-label="Theme">
            {(["auto", "light", "dark"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={settings.theme === t} onClick={() => setSettings({ theme: t })}>
                {t === "auto" ? "ऑटो · Auto" : t === "light" ? "हल्का · Light" : "गहरा · Dark"}
              </button>
            ))}
          </div>
        </div>
        {installEvt && (
          <Row title={<Bi hi="ऐप इंस्टॉल करें" en="Install app (works offline)" />}>
            <button type="button" className="btn small soft press" onClick={() => installEvt.prompt()}><Icon name="download" size={18} /> Install</button>
          </Row>
        )}
      </div>

      <div className="section-h">डेटा · Data</div>
      <div className="inset">
        <Link href="/verify" className="row press">
          <span className="icon-bubble" style={{ background: "var(--green)" }}><Icon name="shield" size={18} /></span>
          <span className="grow"><span className="t" style={{ display: "block" }}><Bi hi="रिकॉर्ड जाँचें" en="Verify record" /></span><span className="s">Hash-chain check · {data.events.length} entries</span></span>
          <Icon name="chevron" size={16} className="mute" />
        </Link>
        <Row title={<Bi hi="वॉइस क्लिप भी शामिल करें" en="Include voice clips in backup" />}>
          <button type="button" className="switch" role="switch" aria-checked={withClips} aria-label="Include clips" onClick={() => setWithClips((v) => !v)} />
        </Row>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn soft press" onClick={doExport}><Icon name="download" size={20} /> <Bi hi="बैकअप" en="Export JSON" /></button>
          <button type="button" className="btn soft press" onClick={() => file.current?.click()}><Icon name="upload" size={20} /> <Bi hi="रिस्टोर" en="Import JSON" /></button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        </div>
        {msg && <div className="row"><span className="s" style={{ color: "var(--ink)" }} role="status">{msg}</span></div>}
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn gray press" onClick={() => loadDemo().then(() => setMsg("Demo data loaded."))}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा" en="Load demo data" /></button>
          {confirmReset ? (
            <button type="button" className="btn danger press" onClick={() => resetAll().then(() => { setConfirmReset(false); setMsg("Everything erased on this device."); })}><Bi hi="पक्का मिटाएँ?" en="Tap again to erase" /></button>
          ) : (
            <button type="button" className="btn danger press" onClick={() => setConfirmReset(true)}><Icon name="trash" size={20} /> <Bi hi="सब मिटाएँ" en="Erase all" /></button>
          )}
        </div>
      </div>

      <div className="section-h">वैकल्पिक AI · Optional LLM fallback</div>
      <div className="inset">
        <div className="row" style={{ display: "block" }}>
          <p className="s" style={{ margin: "0 0 10px", whiteSpace: "normal" }}>
            नियम-आधारित पार्सर बिना कुंजी के चलता है। कुंजी डालने पर, जब नियम समझ न पाएँ तब ही AI से पूछा जाएगा (वाक्य OpenAI को जाएगा)। कुंजी सिर्फ़ इसी फ़ोन में रहती है।
            <br />The rules parser needs no key. If you paste an OpenAI key, it is only asked when rules fail (the sentence is sent to OpenAI). Stored only on this device.
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <input className="field" type="password" autoComplete="off" placeholder="sk-… (optional)" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} aria-label="OpenAI API key" />
            <button type="button" className="btn small soft press" onClick={() => { setSettings({ llmKey: keyDraft.trim() }); setKeyDraft(""); }}>Save</button>
          </div>
          <div className="s" style={{ marginTop: 8 }}>
            {settings.llmKey ? <>Key saved on this device. <button type="button" style={{ color: "var(--red)", fontWeight: 600, minHeight: 44 }} onClick={() => setSettings({ llmKey: "" })}>Remove</button></> : "Key not set. Rules-only mode (default)."}
          </div>
        </div>
      </div>

      <div className="section-h">जानकारी · About</div>
      <GlassSurface className="card">
        <div className="t" style={{ fontWeight: 700 }}>KhataVaani · Bolo Khata</div>
        <p className="mute" style={{ fontSize: 14, margin: "6px 0 0" }}>
          Status: {online ? "online" : "offline"} · STT: Web Speech API (needs internet in Chrome) · Data never leaves this device.
          Tamper-evident hash chain, not tamper-proof.
        </p>
      </GlassSurface>
    </div>
  );
}
