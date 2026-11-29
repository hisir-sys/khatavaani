"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Spark } from "@/components/charts";
import { Avatar, Bi, Icon, PageHeader, Sheet, Trend } from "@/components/ui";
import { rupees } from "@/lib/format";
import { customerSeries, debtorStats } from "@/lib/insights";
import { useStore } from "@/lib/store";
import { nkey } from "@/lib/text";

export default function Customers() {
  const { data, settings, addCustomer, setPhone, loadDemo } = useStore();
  const hi = settings.lang === "hi-IN";
  const t = (h: string, e: string) => (hi ? h : e);
  const [tab, setTab] = useState<"dues" | "all">("dues");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPh] = useState("");
  const [err, setErr] = useState("");

  const stats = useMemo(() => debtorStats(data), [data]);
  const all = useMemo(
    () => stats.map((s) => ({ ...s, phone: data.customers.find((c) => c.name === s.name)?.phone, spark: customerSeries(data.events, s.name, 14) })),
    [stats, data],
  );
  const total = all.filter((x) => x.balance > 0).reduce((s, x) => s + x.balance, 0);
  const dueCount = all.filter((x) => x.balance > 0).length;
  const rows = all
    .filter((x) => (tab === "dues" ? x.balance > 0 : true))
    .filter((x) => !q || nkey(x.name).includes(nkey(q)) || x.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (tab === "dues" ? b.balance - a.balance : a.name.localeCompare(b.name)));

  function save() {
    const n = name.trim();
    if (n.length < 2) return setErr(t("नाम लिखें", "Enter a name"));
    if (!addCustomer(n)) return setErr(t("यह नाम पहले से है", "This name already exists"));
    const cap = n.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    if (phone.trim()) setPhone(cap, phone.trim());
    setName(""); setPh(""); setErr(""); setAdding(false);
  }

  return (
    <div className="page wide">
      <PageHeader
        hi="खाता" en="Khata · customers & dues"
        right={<button type="button" className="pill blue press" onClick={() => setAdding(true)} aria-label="Add customer"><Icon name="plus" size={18} stroke={2.6} /> {t("नया", "New")}</button>}
      />

      <section className="card rise">
        <div className="foot" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>{t("कुल बाकी", "Total due")}</div>
        <div className="big-num" style={{ fontSize: 46, fontWeight: 800, letterSpacing: "-0.035em", color: "var(--orange)", lineHeight: 1.1 }}>{rupees(total)}</div>
        <div className="sub">{t(`${dueCount} लोगों से`, `from ${dueCount} ${dueCount === 1 ? "customer" : "customers"}`)}</div>
      </section>

      <div className="stack" style={{ gap: 12 }}>
        <div className="seg" role="group" aria-label="Filter">
          <button type="button" aria-pressed={tab === "dues"} onClick={() => setTab("dues")}>{t("बाकी", "Dues")}</button>
          <button type="button" aria-pressed={tab === "all"} onClick={() => setTab("all")}>{t("सभी", "All")}</button>
        </div>
        <div style={{ position: "relative" }}>
          <input className="field" style={{ paddingLeft: 44 }} placeholder={t("नाम खोजें", "Search by name")} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
          <Icon name="search" size={20} className="chev" />
          <style>{`.field + svg { position: absolute; left: 14px; top: 15px; pointer-events: none; }`}</style>
        </div>
      </div>

      {rows.length ? (
        <div className="inset">
          {rows.map((x) => (
            <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="row press">
              <Avatar name={x.name} />
              <span className="grow">
                <span className="t" style={{ display: "block" }}>{x.name}</span>
                <span className="s" style={{ display: "block" }}>{x.late ? t("2 हफ़्ते से नहीं दिया", "Not paid in 2+ weeks") : x.phone ?? t("फ़ोन नहीं", "No phone")}</span>
              </span>
              <span className="hide-s"><Spark values={x.spark} /></span>
              <span style={{ textAlign: "right" }}>
                <span className={`amt ${x.balance > 0 ? "due" : "paid"}`} style={{ display: "block" }}>{x.balance < 0 ? `${rupees(x.balance)} ${t("एडवांस", "adv")}` : rupees(x.balance)}</span>
                {x.balance > 0 && <Trend change={x.change7} />}
              </span>
              <Icon name="chevron" size={16} className="chev" />
            </Link>
          ))}
          <style>{`@media (max-width: 420px) { .hide-s { display: none; } }`}</style>
        </div>
      ) : (
        <div className="card" style={{ textAlign: "center" }}>
          <p className="sub" style={{ marginBottom: 14 }}>{tab === "dues" ? t("किसी का बाकी नहीं 🎉", "Nobody owes anything 🎉") : t("कोई ग्राहक नहीं", "No customers yet")}</p>
          {!data.events.length && (
            <button type="button" className="btn primary press" onClick={() => loadDemo()}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा लोड करें" en="Load demo data" /></button>
          )}
        </div>
      )}

      {adding && (
        <Sheet label="Add customer" onClose={() => setAdding(false)}>
          <div className="title2" style={{ marginBottom: 14 }}>{t("नया ग्राहक", "New customer")}</div>
          <div className="stack">
            <input className="field" placeholder={t("नाम", "Name")} value={name} onChange={(e) => setName(e.target.value)} aria-label="Customer name" autoFocus />
            <input className="field" placeholder={t("फ़ोन (वैकल्पिक)", "Phone (optional)")} inputMode="tel" value={phone} onChange={(e) => setPh(e.target.value)} aria-label="Phone" />
            {err && <div className="banner" role="alert"><Icon name="alert" size={20} />{err}</div>}
            <button type="button" className="btn primary press" onClick={save}><Bi hi="जोड़ें" en="Add customer" /></button>
            <button type="button" className="btn gray press" onClick={() => setAdding(false)}>{t("रद्द करें", "Cancel")}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
