"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BASE, EXAMPLES } from "@/lib/examples";
import { StoreProvider, useStore } from "@/lib/store";
import { useOnline } from "@/lib/useAssistant";
import { Bi, GlassSurface, Icon } from "./ui";

const TABS = [
  { href: "/", hi: "बोलें", en: "Speak", icon: "mic", match: (p: string) => p === "/" },
  { href: "/insights", hi: "आँकड़े", en: "Insights", icon: "chart", match: (p: string) => p.startsWith("/insights") },
  { href: "/customers", hi: "खाता", en: "Khata", icon: "people", match: (p: string) => p.startsWith("/customer") },
  { href: "/settings", hi: "सेटिंग", en: "Settings", icon: "gear", match: (p: string) => p.startsWith("/settings") || p.startsWith("/verify") },
];

function TabBar() {
  const path = usePathname() || "/";
  const { settings } = useStore();
  const hi = settings.lang === "hi-IN";
  return (
    <GlassSurface as="nav" className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={t.match(path) ? "page" : undefined}>
          <Icon name={t.icon} size={23} />
          <span className="l">{hi ? t.hi : t.en}</span>
        </Link>
      ))}
    </GlassSurface>
  );
}

function Sidebar() {
  const path = usePathname() || "/";
  const { settings, setSettings } = useStore();
  const hi = settings.lang === "hi-IN";
  return (
    <GlassSurface as="aside" className="sidebar" aria-label="Sidebar">
      <div className="brand">
        <span className="brand-mark"><Icon name="mic" size={22} /></span>
        <span><b>KhataVaani</b><small>{hi ? "बोल दिया, लिख गया" : "Say it, it is written"}</small></span>
      </div>
      <nav className="stack" style={{ gap: 4 }} aria-label="Main">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className="nav-item" aria-current={t.match(path) ? "page" : undefined}>
            <Icon name={t.icon} size={22} />
            <span>{hi ? t.hi : t.en}</span>
          </Link>
        ))}
      </nav>
      <div className="side-foot">
        <Link href="/verify" className="nav-item"><Icon name="shield" size={22} /><span>{hi ? "रिकॉर्ड जाँच" : "Verify record"}</span></Link>
        <div className="seg" role="group" aria-label="Language">
          <button type="button" aria-pressed={!hi} onClick={() => setSettings({ lang: "en-IN", voiceURI: "" })}>English</button>
          <button type="button" aria-pressed={hi} onClick={() => setSettings({ lang: "hi-IN", voiceURI: "" })}>हिन्दी</button>
        </div>
      </div>
    </GlassSurface>
  );
}

function Onboarding() {
  const { ready, settings, setSettings, resetAll } = useStore();
  const hi = settings.lang === "hi-IN";
  if (!ready || settings.onboarded) return null;
  const done = () => setSettings({ onboarded: true });
  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="Welcome">
      <GlassSurface className="sheet">
        <div className="grab" />
        <h2 className="large-title" style={{ fontSize: 30 }}>KhataVaani</h2>
        <p className="subtitle" style={{ fontSize: 17, marginBottom: 14 }}>
          {hi ? "बोलिए, खाता लिख जाएगा। हिन्दी, English या Hinglish में।" : "Speak, and your udhaar khata writes itself. Hindi, English or Hinglish, and any Indian language you pick in Settings."}
        </p>
        <div className="section-h" style={{ marginTop: 6 }}>{hi ? "तीन बातें बोलकर देखें" : "Three things to say"}</div>
        <div className="stack">
          {EXAMPLES.map((e) => (
            <div key={e.text} className="example">
              “{e.text}”
              <small>{hi ? e.hi : e.en}</small>
            </div>
          ))}
        </div>
        <p className="mute" style={{ fontSize: 15, margin: "14px 4px" }}>
          {hi ? "हर एंट्री के साथ आपकी आवाज़ सेव होती है और एक चेन में जुड़ती है, ताकि बाद में कोई चुपके से बदल न सके। हमने कुछ डेमो ग्राहक डाल दिए हैं ताकि ऐप खाली न दिखे।"
              : "Every entry keeps your voice clip and is chained, so later edits are detectable. We loaded a few demo customers so the app is not empty."}
        </p>
        <div className="stack">
          <button type="button" className="btn primary press" onClick={done}>
            <Icon name="mic" size={20} /> {hi ? "शुरू करें" : "Get started"}
          </button>
          <button type="button" className="btn gray press" onClick={() => { void resetAll().then(done); }}>
            {hi ? "खाली खाते से शुरू करें" : "Start with an empty khata"}
          </button>
        </div>
      </GlassSurface>
    </div>
  );
}

function Inner({ children }: { children: ReactNode }) {
  const online = useOnline();
  const { settings } = useStore();
  const hi = settings.lang === "hi-IN";
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const reg = async () => {
      try {
        const r = await navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` });
        const ready = await navigator.serviceWorker.ready;
        const urls = performance.getEntriesByType("resource").map((x) => x.name).filter((u) => u.startsWith(location.origin));
        ready.active?.postMessage({ type: "CACHE_URLS", urls: [location.href, ...urls] });
        void r;
      } catch {
        /* SW is an enhancement only */
      }
    };
    if (document.readyState === "complete") reg();
    else window.addEventListener("load", reg, { once: true });
  }, []);
  return (
    <>
      <Sidebar />
      <div className="blobs" aria-hidden="true"><i /><i /><i /></div>
      <main className="main">
        {!online && (
          <div className="page" style={{ marginBottom: 14 }}><div className="banner" role="status">
            <Icon name="wifioff" size={22} />
            <span>
              {hi ? "ऑफ़लाइन। आपका खाता और रिकॉर्डिंग सुरक्षित हैं। आवाज़ के लिए इंटरनेट चाहिए, तब तक टाइप करें।" : "Offline. Your ledger and clips are safe. Voice needs internet; type for now."}
            </span>
          </div></div>
        )}
        {children}
      </main>
      <TabBar />
      <Onboarding />
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <Inner>{children}</Inner>
    </StoreProvider>
  );
}
