"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bi, Icon, PageHeader } from "@/components/ui";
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
    <div className="page">
      <div style={{ paddingTop: 14 }}>
        <Link href="/settings" className="pill blue press" style={{ width: "fit-content" }}><Icon name="back" size={18} stroke={2.6} /> सेटिंग · Settings</Link>
      </div>
      <PageHeader hi="रिकॉर्ड जाँच" en="Verify record · hash chain" />

      <section className="card rise" style={{ textAlign: "center" }}>
        <span className={`light ${!res ? "empty" : ok ? "good" : "care"}`} style={{ margin: "0 auto 14px", width: 76, height: 76, borderRadius: 24 }}>
          <Icon name={!res ? "lock" : ok ? "shield" : "alert"} size={40} stroke={2.2} />
        </span>
        <div className="title2" style={{ fontSize: 26 }}>{!res ? "…" : ok ? "रिकॉर्ड सही है" : "रिकॉर्ड में बदलाव मिला"}</div>
        <div className="sub" style={{ fontWeight: 600 }}>{!res ? "Checking" : ok ? "Record verified" : "Record altered"}</div>
        {res && <p style={{ margin: "12px 0 0" }} role="status">{res.message}</p>}
        {res && (
          <p className="foot" style={{ margin: "8px 0 0" }}>
            {res.total} entries checked · {res.clipsChecked} voice clips matched
            {res.clipsMissing ? ` · ${res.clipsMissing} clips not on this device` : ""}
          </p>
        )}
        <button type="button" className="btn press" style={{ marginTop: 16 }} onClick={run} disabled={busy}><Bi hi="फिर से जाँचें" en="Verify again" /></button>
      </section>

      <section className="card">
        <div className="headline">यह कैसे काम करता है · How it works</div>
        <p className="sub" style={{ marginTop: 6 }}>
          Each entry stores the SHA-256 of the previous entry and of its voice clip. Change, delete, insert or reorder anything
          and every later link breaks. This is <b>tamper-evident, not tamper-proof</b>: someone with full device access could rebuild
          the whole chain, so keep exported backups somewhere safe. To see a failure, edit an amount inside a backup file and import it.
        </p>
      </section>

      <section>
        <div className="section-h"><span>चेन · Chain (latest first)</span></div>
        {data.events.length ? (
          <div className="inset">
            {[...data.events].map((e, i) => ({ e, i })).reverse().slice(0, 40).map(({ e, i }) => {
              const bad = res && !res.ok && res.brokenIndex === i;
              const after = res && !res.ok && res.brokenIndex >= 0 && i > res.brokenIndex;
              return (
                <div key={e.id} className="row" style={{ alignItems: "flex-start", background: bad ? "var(--red-soft)" : undefined }}>
                  <span className="dot" style={{ marginTop: 8, background: bad ? "var(--red-fill)" : after ? "var(--orange-fill)" : "var(--green-fill)" }} />
                  <span className="grow">
                    <span className="t" style={{ display: "block" }}>#{i + 1} · {e.name} · {e.type} · ₹{Math.abs(e.delta / 100)}</span>
                    <span className="s" style={{ display: "block" }}>{whenShort(e.ts)}</span>
                    <span className="s hash" style={{ display: "block" }}>hash {e.hash.slice(0, 16)}… ← {e.prevHash === "GENESIS" ? "GENESIS" : e.prevHash.slice(0, 16) + "…"}</span>
                    {e.clipHash && <span className="s hash" style={{ display: "block" }}>clip {e.clipHash.slice(0, 16)}…</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card sub">कोई एंट्री नहीं · No entries yet</div>
        )}
      </section>
    </div>
  );
}
