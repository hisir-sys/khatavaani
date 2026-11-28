"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EntryRow, MicOrb, ResultCard } from "@/components/parts";
import { Bi, GlassSurface, Icon } from "@/components/ui";
import { EXAMPLES, MORE_CHIPS } from "@/lib/examples";
import type { VerifyResult } from "@/lib/ledger";
import { useStore } from "@/lib/store";
import { useAssistant } from "@/lib/useAssistant";

export default function Home() {
  const { data, ready, settings, setSettings, verify, loadDemo } = useStore();
  const a = useAssistant();
  const [ver, setVer] = useState<VerifyResult | null>(null);

  useEffect(() => {
    if (ready) verify().then(setVer);
  }, [ready, data.events, verify]);

  const reversed = new Set(data.events.filter((e) => e.reverses).map((e) => e.reverses));
  const recent = [...data.events].reverse().slice(0, 5);
  const hi = settings.lang === "hi-IN";

  const status =
    a.status === "listening" ? (hi ? "सुन रहा हूँ…" : "Listening…")
    : a.status === "thinking" ? (hi ? "समझ रहा हूँ…" : "Working on it…")
    : hi ? "माइक दबाइए और बोलिए" : "Tap the mic and speak";

  return (
    <div className="stack">
      <header className="top">
        <div>
          <h1 className="large-title">KhataVaani</h1>
          <div className="subtitle">बोल दिया, लिख गया · <span lang="en">Say it, it&apos;s written</span></div>
        </div>
        <div style={{ display: "flex", gap: 8, flexDirection: "column", alignItems: "flex-end" }}>
          <button type="button" className="pill press" onClick={() => setSettings({ lang: hi ? "en-IN" : "hi-IN" })} aria-label="Switch language">
            {hi ? "हिं" : "EN"}
          </button>
        </div>
      </header>

      <Link href="/verify" className={`pill press ${ver ? (ver.ok ? "ok" : "bad") : ""}`} style={{ width: "100%", justifyContent: "flex-start" }}>
        <Icon name="shield" size={20} />
        <span style={{ flex: 1, textAlign: "left" }}>
          {!ver ? "…" : ver.ok ? (ver.total ? `रिकॉर्ड सही · Record verified (${ver.total})` : "रिकॉर्ड तैयार · Record ready") : "रिकॉर्ड में बदलाव मिला · Record altered"}
        </span>
        <Icon name="chevron" size={16} />
      </Link>

      <GlassSurface className="rise" style={{ padding: "6px 0 18px" }}>
        <MicOrb status={a.status} level={a.level} onPress={a.onMic} blocked={a.voiceBlocked} />
        <div className="status-line" aria-live="polite">{status}</div>
        <div className="heard">{a.heard ? `“${a.heard}”` : ""}</div>
      </GlassSurface>

      {(a.micNote || a.voiceBlocked) && (
        <div className="banner warn" role="alert">
          <Icon name="alert" size={22} />
          <span>
            {a.micNote ||
              (hi ? "यहाँ आवाज़ उपलब्ध नहीं। Chrome में https या localhost पर खोलें। तब तक नीचे टाइप करें।"
                  : "Voice is unavailable here. Open in Chrome over https or localhost. Type below meanwhile.")}
          </span>
        </div>
      )}

      {a.reply ? (
        <ResultCard reply={a.reply} onPick={a.pickChoice} />
      ) : (
        <GlassSurface strong className="card">
          <div className="title2">{hi ? "ऐसे बोलिए" : "Try saying"}</div>
          <p className="result-text" style={{ marginTop: 8, fontWeight: 600, fontSize: 19 }}>“{EXAMPLES[0].text}”</p>
          <p className="mute" style={{ margin: "6px 0 0", fontSize: 15 }}>
            {hi ? "मैं सेव करूँगा, आपकी आवाज़ रखूँगा और नया बाकी पढ़कर सुनाऊँगा।" : "I will save it, keep your voice clip, and read back the new balance."}
          </p>
        </GlassSurface>
      )}

      {a.showTyped ? (
        <form
          className="rise"
          onSubmit={(e) => { e.preventDefault(); a.submitText(a.draft); }}
          style={{ display: "flex", gap: 10 }}
          aria-label="Typed entry"
        >
          <input
            className="field" value={a.draft} onChange={(e) => a.setDraft(e.target.value)} autoComplete="off"
            placeholder="यहाँ टाइप करें · Type here" aria-label="Type a command" inputMode="text" enterKeyHint="send"
          />
          <button type="submit" className="btn primary press" style={{ width: 60, padding: 0 }} aria-label="Send"><Icon name="send" size={22} /></button>
        </form>
      ) : (
        <button type="button" className="btn gray press" onClick={() => a.setTypedOpen(true)}>
          <Icon name="keyboard" size={22} /> <Bi hi="टाइप करके लिखें" en="Type instead" />
        </button>
      )}

      <div>
        <div className="section-h" style={{ marginTop: 6 }}>उदाहरण · Examples (tap to try)</div>
        <div className="chip-row">
          {[...EXAMPLES.map((e) => e.text), ...MORE_CHIPS].map((s) => (
            <button key={s} type="button" className="chip press" onClick={() => a.submitText(s)}>{s}</button>
          ))}
        </div>
      </div>

      <div>
        <div className="section-h" style={{ display: "flex", justifyContent: "space-between" }}>
          <span>ताज़ा एंट्री · Recent</span>
          {data.events.length > 0 && <Link href="/customers" style={{ color: "var(--blue)", textTransform: "none", letterSpacing: 0 }}>सब देखें · See all</Link>}
        </div>
        {recent.length ? (
          <div className="inset">{recent.map((e) => <EntryRow key={e.id} e={e} reversed={reversed.has(e.id)} />)}</div>
        ) : (
          <GlassSurface className="card" style={{ textAlign: "center" }}>
            <p className="mute" style={{ marginTop: 0 }}>अभी कोई एंट्री नहीं · No entries yet</p>
            <button type="button" className="btn soft press" onClick={() => loadDemo()}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा लोड करें" en="Load demo data" /></button>
          </GlassSurface>
        )}
      </div>
    </div>
  );
}
