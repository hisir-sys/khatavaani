"use client";
import Link from "next/link";
import { useState } from "react";
import { Bi, GlassSurface, Icon } from "@/components/ui";
import { rupees } from "@/lib/format";
import { balanceOf } from "@/lib/ledger";
import { useStore } from "@/lib/store";
import { nkey } from "@/lib/text";

export default function Customers() {
  const { data, addCustomer, setPhone, loadDemo } = useStore();
  const [tab, setTab] = useState<"dues" | "all">("dues");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPh] = useState("");
  const [err, setErr] = useState("");

  const names = new Set<string>([...data.customers.map((c) => c.name), ...data.events.map((e) => e.name)]);
  const all = [...names].map((n) => {
    const evs = data.events.filter((e) => e.name.toLowerCase() === n.toLowerCase());
    return { name: n, balance: balanceOf(data.events, n), last: evs.at(-1)?.ts ?? 0, phone: data.customers.find((c) => c.name === n)?.phone };
  });
  const total = all.filter((x) => x.balance > 0).reduce((s, x) => s + x.balance, 0);
  const dueCount = all.filter((x) => x.balance > 0).length;
  const rows = all
    .filter((x) => (tab === "dues" ? x.balance > 0 : true))
    .filter((x) => !q || nkey(x.name).includes(nkey(q)) || x.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (tab === "dues" ? b.balance - a.balance : a.name.localeCompare(b.name)));

  function save() {
    const n = name.trim();
    if (n.length < 2) return setErr("नाम लिखें · Enter a name");
    if (!addCustomer(n)) return setErr("यह नाम पहले से है · Already exists");
    const cap = n.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    if (phone.trim()) setPhone(cap, phone.trim());
    setName(""); setPh(""); setErr(""); setAdding(false);
  }

  return (
    <div className="stack">
      <header className="top">
        <div>
          <h1 className="large-title">खाता</h1>
          <div className="subtitle">Khata · customers &amp; dues</div>
        </div>
        <button type="button" className="pill blue press" onClick={() => setAdding((v) => !v)} aria-label="Add customer"><Icon name="plus" size={20} /> नया</button>
      </header>

      <GlassSurface strong className="card rise">
        <div className="mute" style={{ fontSize: 14, fontWeight: 600 }}>कुल बाकी · Total due</div>
        <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--orange)" }}>{rupees(total)}</div>
        <div className="mute">{dueCount} लोगों से · from {dueCount} {dueCount === 1 ? "customer" : "customers"}</div>
      </GlassSurface>

      {adding && (
        <GlassSurface className="card pop">
          <div className="stack">
            <input className="field" placeholder="नाम · Name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Customer name" />
            <input className="field" placeholder="फ़ोन · Phone (optional)" inputMode="tel" value={phone} onChange={(e) => setPh(e.target.value)} aria-label="Phone" />
            {err && <div className="banner warn">{err}</div>}
            <button type="button" className="btn primary press" onClick={save}><Bi hi="जोड़ें" en="Add customer" /></button>
          </div>
        </GlassSurface>
      )}

      <div className="seg" role="group" aria-label="Filter">
        <button type="button" aria-pressed={tab === "dues"} onClick={() => setTab("dues")}>बाकी · Dues</button>
        <button type="button" aria-pressed={tab === "all"} onClick={() => setTab("all")}>सभी · All</button>
      </div>
      <input className="field" placeholder="खोजें · Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />

      {rows.length ? (
        <div className="inset">
          {rows.map((x) => (
            <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="row press">
              <span className="avatar">{x.name[0]}</span>
              <span className="grow">
                <span className="t" style={{ display: "block" }}>{x.name}</span>
                <span className="s" style={{ display: "block" }}>{x.phone ?? "फ़ोन नहीं · no phone"}</span>
              </span>
              <span className={`amt ${x.balance > 0 ? "due" : "paid"}`}>{x.balance > 0 ? rupees(x.balance) : x.balance < 0 ? `${rupees(x.balance)} adv` : "₹0"}</span>
              <Icon name="chevron" size={16} className="mute" />
            </Link>
          ))}
        </div>
      ) : (
        <GlassSurface className="card" style={{ textAlign: "center" }}>
          <p className="mute" style={{ marginTop: 0 }}>{tab === "dues" ? "किसी का बाकी नहीं 🎉 · Nobody owes anything" : "कोई ग्राहक नहीं · No customers yet"}</p>
          {!data.events.length && (
            <button type="button" className="btn soft press" onClick={() => loadDemo()}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा लोड करें" en="Load demo data" /></button>
          )}
        </GlassSurface>
      )}
    </div>
  );
}
