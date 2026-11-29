"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BASE, EXAMPLES } from "@/lib/examples";
import { StoreProvider, useStore } from "@/lib/store";
import { useOnline } from "@/lib/useAssistant";
import { Bi, GlassSurface, Icon } from "./ui";

const TABS = [
  { href: "/", hi: "होम", en: "Home", icon: "mic", match: (p: string) => p === "/" },
  { href: "/insights", hi: "आँकड़े", en: "Insights", icon: "chart", match: (p: string) => p.startsWith("/insights") },
  { href: "/customers", hi: "खाता", en: "Khata", icon: "people", match: (p: string) => p.startsWith("/customer") },
  { href: "/settings", hi: "सेटिंग", en: "Settings", icon: "gear", match: (p: string) => p.startsWith("/settings") || p.startsWith("/verify") },
];

function TabBar() {
  const path = usePathname() || "/";
  return (
    <GlassSurface as="nav" className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={t.match(path) ? "page" : undefined}>
          <Icon name={t.icon} size={23} />
          <span className="l">{t.hi}<small>{t.en}</small></span>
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
        <span><b>KhataVaani</b><small>बोल दिया, लिख गया</small></span>
      </div>
      <nav className="stack" style={{ gap: 4 }} aria-label="Main">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className="nav-item" aria-current={t.match(path) ? "page" : undefined}>
            <Icon name={t.icon} size={22} />
            <span>{t.hi}<small>{t.en}</small></span>
          </Link>
        ))}
      </nav>
      <div className="side-foot">
        <Link href="/verify" className="nav-item"><Icon name="shield" size={22} /><span>रिकॉर्ड जाँच<small>Verify record</small></span></Link>
        <div className="seg" role="group" aria-label="Language">
          <button type="button" aria-pressed={hi} onClick={() => setSettings({ lang: "hi-IN" })}>हिन्दी</button>
          <button type="button" aria-pressed={!hi} onClick={() => setSettings({ lang: "en-IN" })}>English</button>
        </div>
      </div>
    </GlassSurface>
  );
}

function Onboarding() {
  const { ready, settings, setSettings, loadDemo } = useStore();
  if (!ready || settings.onboarded) return null;
  const done = () => setSettings({ onboarded: true });
  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="Welcome">
      <GlassSurface className="sheet">
        <div className="grab" />
        <h2 className="large-title" style={{ fontSize: 30 }}>KhataVaani</h2>
        <p className="subtitle" style={{ fontSize: 17, marginBottom: 14 }}>
          बोलिए, खाता लिख जाएगा। <br />
          <span style={{ fontSize: 15 }}>Speak, and your udhaar khata writes itself. Hindi, English or Hinglish.</span>
        </p>
        <div className="section-h" style={{ marginTop: 6 }}>तीन तरीके · Three things to say</div>
        <div className="stack">
          {EXAMPLES.map((e) => (
            <div key={e.text} className="example">
              “{e.text}”
              <small>{e.hi} · {e.en}</small>
            </div>
          ))}
        </div>
        <p className="mute" style={{ fontSize: 14, margin: "14px 4px" }}>
          हर एंट्री के साथ आपकी आवाज़ सेव होती है, और एक सील-बंद चेन में जुड़ती है, ताकि बाद में कोई बदल न सके।
          <br />Every entry keeps your voice clip and is chained, so later edits are detectable.
        </p>
        <div className="stack">
          <button type="button" className="btn primary press" onClick={() => { loadDemo().then(done); }}>
            <Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा के साथ शुरू करें" en="Start with demo data" />
          </button>
          <button type="button" className="btn gray press" onClick={done}>
            <Bi hi="खाली शुरू करें" en="Start empty" />
          </button>
        </div>
      </GlassSurface>
    </div>
  );
}

function Inner({ children }: { children: ReactNode }) {
  const online = useOnline();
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
      <main className="main">
        {!online && (
          <div className="page" style={{ marginBottom: 14 }}><div className="banner" role="status">
            <Icon name="wifioff" size={22} />
            <span>
              ऑफ़लाइन। आपका खाता और रिकॉर्डिंग सुरक्षित हैं। आवाज़ के लिए इंटरनेट चाहिए, तब तक टाइप करें।
              <br /><span style={{ fontWeight: 500 }}>Offline. Your ledger and clips are safe. Voice needs internet; type for now.</span>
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
