"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bi, Icon, PageHeader } from "@/components/ui";
import { providerFor } from "@/lib/llm";
import { useStore } from "@/lib/store";
import { useOnline } from "@/lib/useAssistant";
import { speak, voicesFor, whenVoicesReady } from "@/lib/voice";
import { SPEECH_LANGS } from "@/lib/voiceEnv";
import { VoiceCheck } from "@/components/VoiceCheck";
import { authConfigured, completeSignIn, restoreSession, signInWithGoogle, signOut, type Session } from "@/lib/auth";
import { BASE } from "@/lib/examples";

/* eslint-disable @typescript-eslint/no-explicit-any */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <div className="section-h"><span>{title}</span></div>
      <div className="inset">{children}</div>
    </section>
  );
}

function Row({ title, sub, children }: { title: ReactNode; sub?: string; children?: ReactNode }) {
  return (
    <div className="row">
      <span className="grow"><span className="t" style={{ display: "block" }}>{title}</span>{sub && <span className="s" style={{ display: "block", whiteSpace: "normal" }}>{sub}</span>}</span>
      {children}
    </div>
  );
}

export default function Settings() {
  const { settings, setSettings, data, exportBackup, importBackup, loadDemo, resetAll } = useStore();
  const hi = settings.lang === "hi-IN";
  const t = (h: string, e: string) => (hi ? h : e);
  const online = useOnline();
  const file = useRef<HTMLInputElement>(null);
  const [withClips, setWithClips] = useState(true);
  const [msg, setMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [installEvt, setInstallEvt] = useState<any>(null);
  const [keyDraft, setKeyDraft] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    void completeSignIn().then((s) => (s ? setSession(s) : restoreSession().then(setSession)));
  }, []);

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  useEffect(() => {
    let live = true;
    void whenVoicesReady().then((v) => live && setVoices(v));
    return () => { live = false; };
  }, []);

  const langVoices = voicesFor(settings.lang, voices);
  const provider = providerFor(settings.llmKey);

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
  const test = () => void speak(hi ? "नमस्ते! रमेश का बाकी सात सौ अस्सी रुपये है।" : "Hello! Ramesh owes seven hundred and eighty rupees.", settings.lang, { voiceURI: settings.voiceURI, rate: settings.rate });

  return (
    <div className="page">
      <PageHeader hi="सेटिंग" en="Settings" />

      <Group title={t("आवाज़", "Voice")}>
        <div className="row" style={{ display: "block" }}>
          <div className="t" style={{ marginBottom: 8 }}><Bi hi="ऐप और जवाब की भाषा" en="App and reply language" /></div>
          <div className="seg" role="group" aria-label="App language">
            <button type="button" aria-pressed={settings.lang === "en-IN"} onClick={() => setSettings({ lang: "en-IN", voiceURI: "" })}>English</button>
            <button type="button" aria-pressed={settings.lang === "hi-IN"} onClick={() => setSettings({ lang: "hi-IN", voiceURI: "" })}>हिन्दी</button>
          </div>
        </div>
        <div className="row" style={{ display: "block" }}>
          <div className="t" style={{ marginBottom: 4 }}><Bi hi="सुनने की भाषा (माइक)" en="Listening language (microphone)" /></div>
          <p className="foot" style={{ marginBottom: 10 }}>
            {t("अपनी भाषा में बोलिए। हिन्दी, English और Hinglish सबसे अच्छा समझे जाते हैं। दूसरी भाषाओं के लिए AI कुंजी डालें (नीचे), तब हर भाषा का मतलब समझा जाएगा।",
               "Speak in your own language. Hindi, English and Hinglish are understood best offline. For the other languages, add an AI key (below) so every sentence is understood.")}
          </p>
          <div className="lang-grid" role="group" aria-label="Listening language">
            {SPEECH_LANGS.map((l) => {
              const cur = settings.speechLang || settings.lang;
              return (
                <button key={l.code} type="button" aria-pressed={cur === l.code} onClick={() => setSettings({ speechLang: l.code })}>
                  {l.native}<small>{l.english}</small>
                </button>
              );
            })}
          </div>
        </div>
        <Row title={<Bi hi="जवाब बोलकर सुनाएँ" en="Speak replies aloud" />}>
          <button type="button" className="switch" role="switch" aria-checked={settings.speak} aria-label="Speak replies" onClick={() => setSettings({ speak: !settings.speak })} />
        </Row>
        <div className="row" style={{ display: "block" }}>
          <div className="t" style={{ marginBottom: 8 }}><Bi hi="बोलने वाली आवाज़" en="Reply voice" /></div>
          <select className="field" value={settings.voiceURI} onChange={(e) => setSettings({ voiceURI: e.target.value })} aria-label="Reply voice">
            <option value="">{t("अपने-आप सबसे अच्छी", "Automatic (best available)")}</option>
            {langVoices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}
          </select>
          {langVoices.length === 0 && (
            <p className="foot" style={{ marginTop: 8 }}>
              {t("इस डिवाइस पर इस भाषा की कोई आवाज़ नहीं मिली। फ़ोन/कंप्यूटर की सेटिंग में हिन्दी वॉइस इंस्टॉल करें, या Chrome इस्तेमाल करें।", "No voice for this language was found on this device. Install one in your system settings, or use Chrome.")}
            </p>
          )}
        </div>
        <div className="row" style={{ display: "block" }}>
          <div className="cluster" style={{ justifyContent: "space-between" }}>
            <span className="t"><Bi hi="बोलने की रफ़्तार" en="Speaking speed" /></span>
            <span className="foot">{settings.rate.toFixed(2)}×</span>
          </div>
          <input type="range" min="0.7" max="1.3" step="0.05" value={settings.rate} onChange={(e) => setSettings({ rate: parseFloat(e.target.value) })} aria-label="Speaking speed" />
          <button type="button" className="btn small press" onClick={test}><Icon name="speaker" size={20} /> {t("आवाज़ सुनकर देखें", "Test voice")}</button>
        </div>
      </Group>

      <Group title={t("खाता / साइन-इन", "Account")}>
        <div className="row" style={{ display: "block" }}>
          {session ? (
            <div className="cluster" style={{ flexWrap: "nowrap" }}>
              <span className="icon-bubble" style={{ background: "var(--green-fill)" }}><Icon name="shield" size={18} /></span>
              <span className="grow"><span className="t" style={{ display: "block" }}>{session.user.name}</span><span className="s">{session.user.email}</span></span>
              <button type="button" className="btn small gray press" onClick={() => void signOut().then(() => setSession(null))}>{t("साइन आउट", "Sign out")}</button>
            </div>
          ) : authConfigured() ? (
            <>
              <button type="button" className="btn primary block press" onClick={() => signInWithGoogle(`${location.origin}${BASE}/settings/`)}>{t("Google से साइन इन करें", "Sign in with Google")}</button>
              <p className="foot" style={{ marginTop: 8 }}>{t("साइन-इन सिर्फ़ आपकी पहचान के लिए है। आपका खाता इसी डिवाइस पर रहता है।", "Sign-in only identifies you. Your ledger stays on this device.")}</p>
            </>
          ) : (
            <p className="sub">{t("साइन-इन की कुंजी सेट नहीं है (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)। ऐप बिना साइन-इन के पूरा चलता है।", "Sign-in key not set (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY). The app works fully without signing in.")}</p>
          )}
        </div>
      </Group>

      <Group title={t("आवाज़ जाँच", "Voice check")}><VoiceCheck /></Group>

      <Group title={t("दिखावट", "Appearance")}>
        <div className="row" style={{ display: "block" }}>
          <div className="seg" role="group" aria-label="Theme">
            {(["auto", "light", "dark"] as const).map((x) => (
              <button key={x} type="button" aria-pressed={settings.theme === x} onClick={() => setSettings({ theme: x })}>
                {x === "auto" ? t("ऑटो", "Auto") : x === "light" ? t("हल्का", "Light") : t("गहरा", "Dark")}
              </button>
            ))}
          </div>
        </div>
        {installEvt && (
          <Row title={<Bi hi="ऐप इंस्टॉल करें" en="Install app (works offline)" />}>
            <button type="button" className="btn small press" onClick={() => installEvt.prompt()}><Icon name="download" size={18} /> Install</button>
          </Row>
        )}
      </Group>

      <Group title={t("डेटा", "Data")}>
        <Link href="/verify" className="row press">
          <span className="icon-bubble" style={{ background: "var(--green-fill)" }}><Icon name="shield" size={18} /></span>
          <span className="grow"><span className="t" style={{ display: "block" }}><Bi hi="रिकॉर्ड जाँचें" en="Verify record" /></span><span className="s">Hash-chain check · {data.events.length} entries</span></span>
          <Icon name="chevron" size={16} className="chev" />
        </Link>
        <Row title={<Bi hi="बैकअप में वॉइस क्लिप भी" en="Include voice clips in backup" />}>
          <button type="button" className="switch" role="switch" aria-checked={withClips} aria-label="Include clips" onClick={() => setWithClips((v) => !v)} />
        </Row>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn grow press" onClick={doExport}><Icon name="download" size={20} /> <Bi hi="बैकअप" en="Export JSON" /></button>
          <button type="button" className="btn grow press" onClick={() => file.current?.click()}><Icon name="upload" size={20} /> <Bi hi="रिस्टोर" en="Import JSON" /></button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        </div>
        {msg && <div className="row"><span className="s" style={{ color: "var(--ink)" }} role="status">{msg}</span></div>}
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn gray grow press" onClick={() => loadDemo().then(() => setMsg(t("डेमो डेटा लोड हो गया।", "Demo data loaded.")))}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा" en="Load demo data" /></button>
          {confirmReset ? (
            <button type="button" className="btn danger grow press" onClick={() => resetAll().then(() => { setConfirmReset(false); setMsg("Everything erased on this device."); })}><Bi hi="पक्का मिटाएँ?" en="Tap again to erase" /></button>
          ) : (
            <button type="button" className="btn danger grow press" onClick={() => setConfirmReset(true)}><Icon name="trash" size={20} /> <Bi hi="डेमो/सब डेटा मिटाएँ" en="Clear all data" /></button>
          )}
        </div>
      </Group>

      <Group title={t("हर सवाल का जवाब (वैकल्पिक AI)", "Answer any question (optional AI)")}>
        <div className="row" style={{ display: "block" }}>
          <p className="sub" style={{ margin: "0 0 12px" }}>
            {t(
              "बिना कुंजी के भी ऐप आपके खाते, हिसाब, आँकड़े और मदद के सवालों के जवाब देता है। दुनिया भर के किसी भी सवाल के लिए अपनी Anthropic या OpenAI कुंजी डालें। तब सवाल और आपके खाते का छोटा सार उसी कंपनी को जाएगा। कुंजी सिर्फ़ इसी डिवाइस में रहती है।",
              "Without a key the app already answers questions about your khata, balances, statistics and how to use it. To answer anything in the world, paste your own Anthropic or OpenAI key. Your question and a short summary of your ledger are then sent to that company. The key stays on this device only.",
            )}
          </p>
          <div className="cluster" style={{ flexWrap: "nowrap" }}>
            <input className="field" type="password" autoComplete="off" placeholder="sk-ant-… / sk-…" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} aria-label="AI API key" />
            <button type="button" className="btn small press" disabled={!keyDraft.trim()} onClick={() => { setSettings({ llmKey: keyDraft.trim() }); setKeyDraft(""); }}>{t("सेव", "Save")}</button>
          </div>
          <div className="foot" style={{ marginTop: 10 }}>
            {settings.llmKey ? (
              <>{provider === "anthropic" ? "Anthropic" : "OpenAI"} {t("कुंजी सेव है।", "key saved on this device.")} <button type="button" style={{ color: "var(--red)", fontWeight: 600, minHeight: 44 }} onClick={() => setSettings({ llmKey: "" })}>{t("हटाएँ", "Remove")}</button></>
            ) : t("कुंजी सेट नहीं है। सिर्फ़ ऑफ़लाइन नियम चल रहे हैं।", "Key not set. Offline rules only (default).")}
          </div>
        </div>
      </Group>

      <section className="card">
        <div className="headline">KhataVaani · Bolo Khata</div>
        <p className="foot" style={{ marginTop: 6 }}>
          {online ? "Online" : "Offline"} · Speech recognition: Web Speech API (needs internet in Chrome) · Your ledger stays on this device.
          The hash chain is tamper-evident, not tamper-proof.
        </p>
      </section>
    </div>
  );
}
