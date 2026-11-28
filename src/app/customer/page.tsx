"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { EntryRow } from "@/components/parts";
import { Bi, GlassSurface, Icon } from "@/components/ui";
import { reminderText, rupees, waLink } from "@/lib/format";
import { balanceOf } from "@/lib/ledger";
import { useStore } from "@/lib/store";

function Detail() {
  const name = useSearchParams().get("name") ?? "";
  const { data, settings, setPhone, ready } = useStore();
  const saved = data.customers.find((c) => c.name === name)?.phone ?? "";
  const [phone, setPh] = useState("");
  const [flash, setFlash] = useState(false);
  useEffect(() => setPh(saved), [saved]);

  const events = data.events.filter((e) => e.name.toLowerCase() === name.toLowerCase());
  const bal = balanceOf(data.events, name);
  const reversed = new Set(data.events.filter((e) => e.reverses).map((e) => e.reverses));
  const known = events.length > 0 || data.customers.some((c) => c.name === name);

  return (
    <div className="stack">
      <Link href="/customers" className="pill blue press" style={{ alignSelf: "flex-start", width: "fit-content" }}><Icon name="back" size={18} /> खाता · Khata</Link>

      {ready && !known ? (
        <GlassSurface className="card">ग्राहक नहीं मिला · Customer not found</GlassSurface>
      ) : (
        <>
          <GlassSurface strong className="card rise" style={{ textAlign: "center" }}>
            <span className="avatar" style={{ margin: "0 auto 10px", width: 72, height: 72, fontSize: 30 }}>{name[0]}</span>
            <h1 className="title2" style={{ fontSize: 28 }}>{name}</h1>
            <div className="mute" style={{ marginTop: 10, fontSize: 14, fontWeight: 600 }}>{bal < 0 ? "एडवांस · Advance" : "कुल बाकी · Balance due"}</div>
            <div style={{ fontSize: 44, fontWeight: 800, letterSpacing: "-0.02em", color: bal > 0 ? "var(--orange)" : "var(--green)" }}>{rupees(bal)}</div>
          </GlassSurface>

          <GlassSurface className="card">
            <div className="section-h" style={{ margin: "0 0 8px" }}>फ़ोन नंबर · Phone</div>
            <div style={{ display: "flex", gap: 10 }}>
              <input className="field" inputMode="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPh(e.target.value)} aria-label="Phone number" />
              <button type="button" className="btn soft small press" onClick={() => { setPhone(name, phone.trim()); setFlash(true); setTimeout(() => setFlash(false), 1500); }}>
                {flash ? <Icon name="check" size={20} /> : "सेव"}
              </button>
            </div>
            <div style={{ marginTop: 12 }}>
              <a className={`btn green press ${bal <= 0 ? "" : ""}`} href={waLink(saved || phone, reminderText(name, bal > 0 ? bal : 0, settings.lang))} target="_blank" rel="noopener noreferrer">
                <Icon name="wa" size={22} /> <Bi hi="WhatsApp पर याद दिलाएँ" en="Send WhatsApp reminder" />
              </a>
              {!(saved || phone) && <p className="mute" style={{ fontSize: 13, margin: "8px 4px 0" }}>नंबर सेव नहीं है, WhatsApp में खुद चुनना होगा · No number saved, you will pick the contact in WhatsApp.</p>}
            </div>
          </GlassSurface>

          <div>
            <div className="section-h">पूरा इतिहास · Full history ({events.length})</div>
            {events.length ? (
              <div className="inset">
                {[...events].reverse().map((e) => <EntryRow key={e.id} e={e} reversed={reversed.has(e.id)} showName={false} />)}
              </div>
            ) : (
              <GlassSurface className="card mute">कोई एंट्री नहीं · No entries yet</GlassSurface>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function CustomerPage() {
  return (
    <Suspense fallback={null}>
      <Detail />
    </Suspense>
  );
}
