"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AreaChart } from "@/components/charts";
import { EntryRow, MicOrb, TurnView } from "@/components/parts";
import { VoiceCheck } from "@/components/VoiceCheck";
import { Avatar, Bi, Icon, PageHeader, Trend } from "@/components/ui";
import { rupees } from "@/lib/format";
import { EXAMPLES, MORE_CHIPS } from "@/lib/examples";
import { buildInsights, dailySeries, explain } from "@/lib/insights";
import type { VerifyResult } from "@/lib/ledger";
import { useStore } from "@/lib/store";
import { useAssistant } from "@/lib/useAssistant";
import { speak } from "@/lib/voice";

export default function Home() {
  const { data, ready, settings, setSettings, verify, loadDemo } = useStore();
  const a = useAssistant();
  const [ver, setVer] = useState<VerifyResult | null>(null);
  const hi = settings.lang === "hi-IN";

  useEffect(() => {
    if (ready) verify().then(setVer);
  }, [ready, data.events, verify]);

  const ins = useMemo(() => buildInsights(data), [data]);
  const series = useMemo(() => dailySeries(data.events, 14), [data.events]);
  const ex = useMemo(() => explain(ins), [ins]);
  const reversed = new Set(data.events.filter((e) => e.reverses).map((e) => e.reverses));
  const recent = [...data.events].reverse().slice(0, 5);
  const turns = [...a.thread].reverse();
  const light = ins.level;

  const status =
    a.status === "listening" ? (hi ? "सुन रहा हूँ…" : "Listening…")
    : a.status === "thinking" ? (hi ? "समझ रहा हूँ…" : "Working on it…")
    : hi ? "माइक दबाइए और बोलिए" : "Tap the mic and speak";

  const onSpeak = (text: string) => void speak(text, settings.lang, { voiceURI: settings.voiceURI, rate: settings.rate });

  return (
    <div className="page wide">
      <PageHeader
        hi="KhataVaani"
        en="KhataVaani"
        caption={hi ? "Say it, it is written" : "बोल दिया, लिख गया"}
        right={
          <Link href="/verify" className={`pill press ${ver ? (ver.ok ? "ok" : "bad") : ""}`} aria-label="Verify record">
            <Icon name="shield" size={18} />
            <span>{!ver ? "…" : ver.ok ? (hi ? "रिकॉर्ड सही" : "Record verified") : hi ? "बदलाव मिला" : "Altered"}</span>
          </Link>
        }
      />

      <div className="stack-lg">
        {/* ---------------- assistant ---------------- */}
        <div className="col">
          <section className="card hero rise" aria-label="Voice assistant">
            <MicOrb status={a.status} level={a.level} onPress={a.onMic} blocked={a.voiceBlocked} flash={a.flash} label={hi ? "बोलें" : "Speak"} />
            <div className="status-line" aria-live="polite">{status}</div>
            <div className="heard">{a.heard && a.status !== "idle" ? `“${a.heard}”` : ""}</div>
            <div className="cluster" style={{ justifyContent: "center", marginTop: 10 }}>
              <button type="button" className="pill press" onClick={() => void a.playDemo()} aria-pressed={a.demoRunning}>
                <Icon name={a.demoRunning ? "stop" : "play"} size={16} /> {a.demoRunning ? (hi ? "डेमो रोकें" : "Stop demo") : hi ? "डेमो मोड" : "Demo mode"}
              </button>
            </div>
            {a.speaking && (
              <button type="button" className="pill press" onClick={a.stopTalking} style={{ marginTop: 8 }}>
                <Icon name="stop" size={16} /> {hi ? "बोलना रोकें" : "Stop speaking"}
              </button>
            )}
          </section>

          {a.familyBanner && (
            <div className="banner" role="alert"><Icon name="alert" size={22} /><span>{a.familyBanner}</span></div>
          )}
          {(a.micNote || (a.voiceBlocked && !a.familyBanner)) && (
            <div className="banner" role="alert">
              <Icon name="alert" size={22} />
              <span>
                {a.micNote ||
                  (hi ? "इस पेज पर आवाज़ उपलब्ध नहीं है। Chrome में https या localhost पर खोलें। तब तक नीचे टाइप करके पूछें।"
                      : "Voice is not available on this page. Open it in Chrome over https or localhost. You can type below meanwhile.")}
              </span>
            </div>
          )}

          {(a.lastError && a.failures >= 1) && (
            <section className="inset rise" aria-label="Voice check"><VoiceCheck /></section>
          )}

          <form className="composer" onSubmit={(e) => { e.preventDefault(); if (a.draft.trim()) void a.submitText(a.draft); }} aria-label="Type a message">
            <input
              className="field" value={a.draft} onChange={(e) => a.setDraft(e.target.value)} autoComplete="off" enterKeyHint="send"
              placeholder={hi ? "टाइप करें या कुछ भी पूछें…" : "Type, or ask anything…"} aria-label={hi ? "संदेश लिखें" : "Type a command or question"}
            />
            <button type="submit" className="send" aria-label="Send" disabled={!a.draft.trim()}><Icon name="send" size={22} stroke={2.4} /></button>
          </form>

          {turns.length > 0 ? (
            <div className="thread" aria-label="Conversation">
              {turns.map((t) => (
                <TurnView key={t.id} turn={t} hi={hi} onPick={a.pickChoice} onSuggest={(s) => void a.submitText(s)} onSpeak={onSpeak} />
              ))}
              <button type="button" className="btn gray small press" onClick={a.clearThread} style={{ alignSelf: "center" }}>{hi ? "बातचीत साफ़ करें" : "Clear conversation"}</button>
            </div>
          ) : (
            <section className="card rise" aria-label="Examples">
              <div className="title2">{hi ? "ऐसे बोलिए" : "Try saying"}</div>
              <p className="sub" style={{ marginTop: 6 }}>
                {hi ? "जैसे दुकान पर बोलते हैं वैसे। मैं नाम, रकम और सामान पहचानूँगा। कोई सवाल भी पूछ सकते हैं।" : "Talk the way you do at the counter. I pick out the name, amount and items. You can also ask questions."}
              </p>
              <div className="stack" style={{ marginTop: 14, gap: 10 }}>
                {EXAMPLES.map((e) => (
                  <button key={e.text} type="button" className="example press" style={{ textAlign: "left" }} onClick={() => void a.submitText(e.text)}>
                    “{e.text}”
                    <small>{hi ? e.hi : e.en} · {hi ? "छूकर आज़माएँ" : "tap to try"}</small>
                  </button>
                ))}
              </div>
              <div className="section-h" style={{ marginTop: 18, paddingLeft: 0 }}>{hi ? "सवाल भी पूछें" : "Or ask a question"}</div>
              <div className="chip-row">
                {[...MORE_CHIPS, "Who owes the most?", "How is my business?", "Mujhe samajh nahi aaya"].map((s) => (
                  <button key={s} type="button" className="chip press" onClick={() => void a.submitText(s)}>{s}</button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* ---------------- glance ---------------- */}
        <div className="col">
          <section className="card rise" aria-label="Summary">
            <div className="section-h" style={{ padding: 0, marginBottom: 6 }}>
              <span>{hi ? "आपको लेना है" : "People owe you"}</span>
              <Link href="/insights">{hi ? "सब देखें" : "Details"}</Link>
            </div>
            <div className="cluster" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
              <div className="big-num" style={{ fontSize: 44, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.05 }}>{rupees(ins.outstanding)}</div>
              <div style={{ textAlign: "right" }}>
                <Trend change={ins.week.net} />
                <div className="foot" style={{ marginTop: 4 }}>{hi ? "पिछले 7 दिन में" : "in the last 7 days"}</div>
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              {data.events.length > 0 ? <AreaChart series={series} label={hi ? "पिछले 14 दिन में बाकी रकम" : "Amount due over the last 14 days"} /> : null}
            </div>
            <Link href="/insights" className="verdict press" style={{ marginTop: 14, alignItems: "center", gap: 12 }}>
              <span className={`light ${light}`} style={{ width: 48, height: 48, borderRadius: 15 }}>
                <Icon name={light === "care" ? "alert" : light === "empty" ? "info" : "check"} size={24} stroke={2.4} />
              </span>
              <span className="grow">
                <span className="headline" style={{ display: "block" }}>{hi ? ex.title.hi : ex.title.en}</span>
                <span className="foot" style={{ display: "block" }}>{hi ? ex.lines[0].hi : ex.lines[0].en}</span>
              </span>
              <Icon name="chevron" size={16} className="chev" />
            </Link>
          </section>

          {ins.top.length > 0 && (
            <section aria-label="Top dues">
              <div className="section-h"><span>{hi ? "सबसे ज़्यादा बाकी" : "Biggest dues"}</span><Link href="/customers">{hi ? "सभी" : "All"}</Link></div>
              <div className="inset">
                {ins.top.slice(0, 3).map((x) => (
                  <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="row press">
                    <Avatar name={x.name} />
                    <span className="grow"><span className="t" style={{ display: "block" }}>{x.name}</span>
                      <span className="s" style={{ display: "block" }}>{x.lastPaidDays === null ? (hi ? "अभी तक पेमेंट नहीं" : "No payment yet") : hi ? `${x.lastPaidDays} दिन पहले दिया` : `Paid ${x.lastPaidDays}d ago`}</span></span>
                    <span style={{ textAlign: "right" }}><span className="amt due" style={{ display: "block" }}>{rupees(x.balance)}</span><Trend change={x.change7} /></span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section aria-label="Recent entries">
            <div className="section-h"><span>{hi ? "ताज़ा एंट्री" : "Recent entries"}</span></div>
            {!ready ? (
              <div className="inset" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="row"><span className="skel" style={{ width: 36, height: 36, borderRadius: 10 }} /><span className="grow"><span className="skel" style={{ width: "60%", height: 14, display: "block" }} /><span className="skel" style={{ width: "35%", height: 11, display: "block", marginTop: 8 }} /></span></div>)}</div>
            ) : recent.length ? (
              <div className="inset">{recent.map((e) => <EntryRow key={e.id} e={e} reversed={reversed.has(e.id)} />)}</div>
            ) : (
              <div className="card" style={{ textAlign: "center" }}>
                <p className="sub" style={{ marginBottom: 12 }}>{hi ? "अभी कोई एंट्री नहीं" : "No entries yet"}</p>
                <button type="button" className="btn primary press" onClick={() => loadDemo()}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा लोड करें" en="Load demo data" /></button>
              </div>
            )}
          </section>
          <div className="foot" style={{ textAlign: "center" }}>
            <button type="button" className="press" style={{ color: "var(--blue)", fontWeight: 600, minHeight: 44 }} onClick={() => setSettings({ lang: hi ? "en-IN" : "hi-IN" })}>
              {hi ? "Switch to English" : "हिन्दी में बदलें"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
