"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bi, GlassSurface, Icon } from "@/components/ui";
import { whenShort } from "@/lib/format";
import type { VerifyResult } from "@/lib/ledger";
import { useStore } from "@/lib/store";

export default function Verify() {
  const { data, verify, ready } = useStore();
  const [res, setRes] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    const r = await verify();
    setRes(r);
    setBusy(false);
  }, [verify]);

  useEffect(() => {
    if (ready) run();
  }, [ready, data.events, run]);

  const ok = res?.ok;
  return (
    <div className="stack">
      <Link href="/settings" className="pill blue press" style={{ width: "fit-content" }}><Icon name="back" size={18} /> सेटिंग · Settings</Link>
      <header className="top">
        <div><h1 className="large-title">रिकॉर्ड जाँच</h1><div className="subtitle">Verify record · hash chain</div></div>
      </header>

      <GlassSurface strong className="card rise" style={{ textAlign: "center" }}>
        <span className="icon-bubble" style={{ margin: "0 auto 12px", width: 72, height: 72, borderRadius: 22, background: !res ? "#8e8e93" : ok ? "var(--green)" : "var(--red)" }}>
          <Icon name={!res ? "lock" : ok ? "shield" : "alert"} size={40} />
        </span>
        <div className="title2" style={{ fontSize: 26 }}>
          {!res ? "…" : ok ? "रिकॉर्ड सही है" : "रिकॉर्ड में बदलाव मिला"}
        </div>
        <div className="mute" style={{ fontWeight: 600 }}>{!res ? "Checking" : ok ? "Record verified" : "Record altered"}</div>
        {res && <p style={{ margin: "12px 0 0" }} role="status">{res.message}</p>}
        {res && (
          <p className="mute" style={{ margin: "8px 0 0", fontSize: 14 }}>
            {res.total} entries checked · {res.clipsChecked} voice clips matched
            {res.clipsMissing ? ` · ${res.clipsMissing} clips not on this device` : ""}
          </p>
        )}
        <button type="button" className="btn soft press" style={{ marginTop: 14 }} onClick={run} disabled={busy}><Bi hi="फिर से जाँचें" en="Verify again" /></button>
      </GlassSurface>

      <GlassSurface className="card">
        <div className="t" style={{ fontWeight: 700 }}>यह कैसे काम करता है · How it works</div>
        <p className="mute" style={{ fontSize: 14, margin: "6px 0 0" }}>
          Each entry stores the SHA-256 of the previous entry and of its voice clip. Change, delete, insert or reorder anything
          and every later link breaks. This is <b>tamper-evident, not tamper-proof</b>: someone with full device access could rebuild
          the whole chain, so keep exported backups somewhere safe. To see a failure, edit an amount inside a backup file and import it.
        </p>
      </GlassSurface>

      <div>
        <div className="section-h">चेन · Chain (latest first)</div>
        {data.events.length ? (
          <div className="inset">
            {[...data.events].map((e, i) => ({ e, i })).reverse().slice(0, 40).map(({ e, i }) => {
              const bad = res && !res.ok && res.brokenIndex === i;
              const after = res && !res.ok && res.brokenIndex >= 0 && i > res.brokenIndex;
              return (
                <div key={e.id} className="row" style={{ alignItems: "flex-start", background: bad ? "var(--red-soft)" : undefined }}>
                  <span className="dot" style={{ marginTop: 8, background: bad ? "var(--red)" : after ? "var(--orange)" : "var(--green)" }} />
                  <span className="grow">
                    <span className="t" style={{ display: "block" }}>#{i + 1} · {e.name} · {e.type} · ₹{Math.abs(e.delta / 100)}</span>
                    <span className="s mono hash" style={{ display: "block" }}>{whenShort(e.ts)}</span>
                    <span className="s mono hash" style={{ display: "block" }}>hash {e.hash.slice(0, 16)}… ← {e.prevHash === "GENESIS" ? "GENESIS" : e.prevHash.slice(0, 16) + "…"}</span>
                    {e.clipHash && <span className="s mono hash" style={{ display: "block" }}>clip {e.clipHash.slice(0, 16)}…</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <GlassSurface className="card mute">कोई एंट्री नहीं · No entries yet</GlassSurface>
        )}
      </div>
    </div>
  );
}
