"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Spark } from "@/components/charts";
import { EntryRow } from "@/components/parts";
import { Avatar, Bi, Icon, Trend } from "@/components/ui";
import { reminderText, rupees, waLink } from "@/lib/format";
import { customerSeries, debtorStats } from "@/lib/insights";
import { balanceOf } from "@/lib/ledger";
import { useStore } from "@/lib/store";

function Detail() {
  const name = useSearchParams().get("name") ?? "";
  const { data, settings, setPhone, ready } = useStore();
  const hi = settings.lang === "hi-IN";
  const t = (h: string, e: string) => (hi ? h : e);
  const saved = data.customers.find((c) => c.name === name)?.phone ?? "";
  const [phone, setPh] = useState("");
  const [flash, setFlash] = useState(false);
  useEffect(() => setPh(saved), [saved]);

  const events = data.events.filter((e) => e.name.toLowerCase() === name.toLowerCase());
  const bal = balanceOf(data.events, name);
  const reversed = new Set(data.events.filter((e) => e.reverses).map((e) => e.reverses));
  const known = events.length > 0 || data.customers.some((c) => c.name === name);
  const stat = useMemo(() => debtorStats(data).find((s) => s.name.toLowerCase() === name.toLowerCase()), [data, name]);
  const spark = useMemo(() => customerSeries(data.events, name, 30), [data.events, name]);

  return (
    <div className="page">
      <div style={{ paddingTop: 14 }}>
        <Link href="/customers" className="pill blue press" style={{ width: "fit-content" }}><Icon name="back" size={18} stroke={2.6} /> {t("खाता", "Khata")}</Link>
      </div>

      {ready && !known ? (
        <div className="card">{t("ग्राहक नहीं मिला", "Customer not found")}</div>
      ) : (
        <>
          <section className="card rise" style={{ textAlign: "center" }}>
            <div style={{ display: "grid", placeItems: "center" }}><Avatar name={name || "?"} size={76} /></div>
            <h1 className="title2" style={{ fontSize: 28, marginTop: 10 }}>{name}</h1>
            <div className="foot" style={{ marginTop: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>{bal < 0 ? t("एडवांस", "Advance") : t("कुल बाकी", "Balance due")}</div>
            <div className="big-num" style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1, color: bal > 0 ? "var(--orange)" : "var(--green)" }}>{rupees(bal)}</div>
            {stat && bal > 0 && (
              <div className="cluster" style={{ justifyContent: "center", marginTop: 10 }}>
                <Trend change={stat.change7} /><span className="foot">{t("पिछले 7 दिन में", "in the last 7 days")}</span>
              </div>
            )}
            {events.length > 1 && <div style={{ display: "grid", placeItems: "center", marginTop: 12 }}><Spark values={spark} width={220} height={44} /><span className="foot">{t("30 दिन का ग्राफ़", "30-day trend")}</span></div>}
            {stat && <p className="sub" style={{ marginTop: 10 }}>{stat.lastPaidDays === null ? t("अभी तक कोई पेमेंट नहीं आया।", "No payment yet.") : stat.lastPaidDays === 0 ? t("आज पेमेंट आया।", "Paid today.") : t(`आख़िरी पेमेंट ${stat.lastPaidDays} दिन पहले।`, `Last paid ${stat.lastPaidDays} day${stat.lastPaidDays === 1 ? "" : "s"} ago.`)}</p>}
          </section>

          <section className="card">
            <div className="section-h" style={{ padding: 0, marginBottom: 8 }}>{t("फ़ोन नंबर", "Phone")}</div>
            <div className="cluster" style={{ flexWrap: "nowrap" }}>
              <input className="field" inputMode="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPh(e.target.value)} aria-label="Phone number" />
              <button type="button" className="btn small press" onClick={() => { setPhone(name, phone.trim()); setFlash(true); setTimeout(() => setFlash(false), 1500); }}>
                {flash ? <Icon name="check" size={20} /> : t("सेव", "Save")}
              </button>
            </div>
            <div style={{ marginTop: 12 }}>
              <a className="btn green block press" href={waLink(saved || phone, reminderText(name, bal > 0 ? bal : 0, settings.lang))} target="_blank" rel="noopener noreferrer">
                <Icon name="wa" size={22} /> <Bi hi="WhatsApp पर याद दिलाएँ" en="Send WhatsApp reminder" />
              </a>
              {!(saved || phone) && <p className="foot" style={{ margin: "8px 4px 0" }}>{t("नंबर सेव नहीं है, WhatsApp में खुद संपर्क चुनना होगा।", "No number saved, you will pick the contact in WhatsApp.")}</p>}
            </div>
          </section>

          <section>
            <div className="section-h"><span>{t("पूरा इतिहास", "Full history")} ({events.length})</span></div>
            {events.length ? (
              <div className="inset">{[...events].reverse().map((e) => <EntryRow key={e.id} e={e} reversed={reversed.has(e.id)} showName={false} />)}</div>
            ) : (
              <div className="card sub">{t("कोई एंट्री नहीं", "No entries yet")}</div>
            )}
          </section>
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
