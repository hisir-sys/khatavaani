"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AreaChart, BarsChart, Ring } from "@/components/charts";
import { Avatar, Bi, Icon, PageHeader, Trend } from "@/components/ui";
import { rupees } from "@/lib/format";
import { bucketize, buildInsights, dailySeries, explain } from "@/lib/insights";
import { useStore } from "@/lib/store";

type Range = 7 | 30 | 90;

/** "+₹X vs last week" with colour that says whether the change is good or bad. */
function Vs({ cur, prev, goodWhen, hi }: { cur: number; prev: number; goodWhen: "up" | "down"; hi: boolean }) {
  const d = Math.round(cur - prev);
  if (d === 0) return <span className="foot">{hi ? "पिछले हफ़्ते जितना" : "same as last week"}</span>;
  const good = (d > 0) === (goodWhen === "up");
  return (
    <>
      <span className={`badge ${good ? "down" : "up"}`} style={{ alignSelf: "flex-start" }}>
        <Icon name={d > 0 ? "up" : "down"} size={13} stroke={2.6} />
        ₹{Math.abs(d).toLocaleString("en-IN")}
      </span>
      <span className="foot">{hi ? "पिछले हफ़्ते से" : "vs last week"}</span>
    </>
  );
}

export default function Insights() {
  const { data, settings, loadDemo } = useStore();
  const hi = settings.lang === "hi-IN";
  const [range, setRange] = useState<Range>(30);

  const ins = useMemo(() => buildInsights(data), [data]);
  const ex = useMemo(() => explain(ins), [ins]);
  const series = useMemo(() => dailySeries(data.events, range), [data.events, range]);
  const buckets = useMemo(() => bucketize(dailySeries(data.events, range), range === 7 ? 1 : range === 30 ? 3 : 7), [data.events, range]);
  const maxDue = Math.max(...ins.top.map((x) => x.balance), 1);
  const empty = ins.level === "empty";
  const t = (h: string, e: string) => (hi ? h : e);

  const first = series[0]?.outstanding ?? 0;
  const lastV = series[series.length - 1]?.outstanding ?? 0;
  const rangeChange = lastV - first;

  return (
    <div className="page wide">
      <PageHeader hi="आँकड़े" en="Insights · graphs & statistics" />

      {empty ? (
        <div className="card rise" style={{ textAlign: "center", padding: 32 }}>
          <div className={`light empty`} style={{ margin: "0 auto 16px" }}><Icon name="chart" size={30} /></div>
          <div className="title2">{t("अभी कोई आँकड़े नहीं", "No numbers yet")}</div>
          <p className="sub" style={{ margin: "8px auto 18px", maxWidth: "36ch" }}>{t("पहली एंट्री बोलिए या डेमो डेटा देखें।", "Say your first entry, or look at demo data.")}</p>
          <div className="cluster" style={{ justifyContent: "center" }}>
            <Link href="/" className="btn primary press"><Icon name="mic" size={20} /> <Bi hi="बोलकर लिखें" en="Speak an entry" /></Link>
            <button type="button" className="btn press" onClick={() => loadDemo()}><Icon name="sparkle" size={20} /> <Bi hi="डेमो डेटा" en="Demo data" /></button>
          </div>
        </div>
      ) : (
        <>
          {/* ---------- in simple words ---------- */}
          <section className="card rise" aria-label="In simple words">
            <div className="verdict">
              <span className={`light ${ex.level}`} aria-hidden="true">
                <Icon name={ex.level === "care" ? "alert" : "check"} size={32} stroke={2.4} />
              </span>
              <div className="grow">
                <div className="foot" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>{t("सरल भाषा में", "In simple words")}</div>
                <div className="title2" style={{ marginTop: 2 }}>{t(ex.title.hi, ex.title.en)}</div>
              </div>
            </div>
            <ul className="say-simple">
              {ex.lines.map((l, i) => <li key={i}>{t(l.hi, l.en)}</li>)}
            </ul>
            <div className="tip">{t(ex.tip.hi, ex.tip.en)}</div>
            <div className="foot" style={{ marginTop: 12 }}>
              {t("हरा = ठीक  ·  पीला = ध्यान रखें  ·  लाल = सावधान", "Green = fine  ·  Yellow = keep an eye  ·  Red = be careful")}
            </div>
          </section>

          {/* ---------- numbers ---------- */}
          <section className="kpis four" aria-label="Key numbers">
            <div className="kpi">
              <span className="lab">{t("आपको लेना है", "People owe you")}</span>
              <span className="val" style={{ color: "var(--orange)" }}>{rupees(ins.outstanding)}</span>
              <span className="foot">{ins.debtors} {t("लोगों से", ins.debtors === 1 ? "person" : "people")}</span>
            </div>
            <div className="kpi">
              <span className="lab">{t("इस हफ़्ते उधार दिया", "Given this week")}</span>
              <span className="val">{rupees(ins.week.given)}</span>
              <Vs cur={ins.week.given} prev={ins.prevWeek.given} goodWhen="down" hi={hi} />
            </div>
            <div className="kpi">
              <span className="lab">{t("इस हफ़्ते वापस मिला", "Got back this week")}</span>
              <span className="val" style={{ color: "var(--green)" }}>{rupees(ins.week.got)}</span>
              <Vs cur={ins.week.got} prev={ins.prevWeek.got} goodWhen="up" hi={hi} />
            </div>
            <div className="kpi">
              <span className="lab">{t("ढेर बढ़ा या घटा?", "Pile: up or down?")}</span>
              <span className="val" style={{ color: ins.week.net > 0 ? "var(--red)" : "var(--green)" }}>{ins.week.net > 0 ? "▲ " : ins.week.net < 0 ? "▼ " : ""}{rupees(ins.week.net)}</span>
              <span className="foot">{ins.week.net > 0 ? t("ज़्यादा उधार गया", "more went out") : ins.week.net < 0 ? t("ज़्यादा वापस आया", "more came back") : t("बराबर", "even")}</span>
            </div>
          </section>

          <div className="seg" role="group" aria-label="Time range" style={{ maxWidth: 420 }}>
            {([7, 30, 90] as Range[]).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r} {t("दिन", "days")}</button>
            ))}
          </div>

          <div className="grid two">
            <section className="card" aria-label="Amount due over time">
              <div className="headline">{t("लोगों पर कितना बाकी है", "How much people owe you")}</div>
              <p className="sub" style={{ margin: "4px 0 10px" }}>
                {rangeChange > 0
                  ? t(`${range} दिन में ${rupees(rangeChange)} बढ़ा। ऊपर जाना = ज़्यादा बाकी।`, `Up ${rupees(rangeChange)} in ${range} days. Going up means more unpaid.`)
                  : rangeChange < 0
                    ? t(`${range} दिन में ${rupees(rangeChange)} घटा। नीचे जाना = अच्छा।`, `Down ${rupees(rangeChange)} in ${range} days. Going down is good.`)
                    : t("लगभग बराबर रहा।", "Stayed about the same.")}
              </p>
              <AreaChart series={series} label={t("बाकी रकम", "Amount due over time")} />
              <div className="foot" style={{ marginTop: 6 }}>{t("ग्राफ़ पर उँगली रखकर किसी भी दिन की रकम देखें।", "Touch the graph to read any day.")}</div>
            </section>

            <section className="card" aria-label="Given and received">
              <div className="headline">{t("दिया बनाम वापस मिला", "Given vs got back")}</div>
              <div className="legend" style={{ margin: "6px 0 10px" }}>
                <span><i style={{ background: "var(--orange-fill)" }} />{t("उधार दिया", "Given on udhaar")}</span>
                <span><i style={{ background: "var(--green-fill)" }} />{t("वापस मिला", "Got back")}</span>
              </div>
              <BarsChart buckets={buckets} label={t("उधार दिया और वापस मिला", "Given on udhaar and received")} />
              <p className="foot" style={{ marginTop: 6 }}>{t("हरा नारंगी से ऊँचा हो तो बहुत अच्छा।", "When green is taller than orange, that is great.")}</p>
            </section>
          </div>

          <div className="grid two">
            <section className="card" aria-label="Collection rate">
              <div className="headline" style={{ marginBottom: 12 }}>{t("कितना वापस आया (30 दिन)", "How much came back (30 days)")}</div>
              {ins.collectionRate === null ? (
                <p className="sub">{t("पिछले 30 दिन में कोई उधार नहीं दिया।", "No udhaar was given in the last 30 days.")}</p>
              ) : (
                <div className="ring-wrap">
                  <Ring percent={ins.collectionRate} color={ins.collectionRate >= 70 ? "var(--green-fill)" : ins.collectionRate >= 40 ? "var(--orange-fill)" : "var(--red-fill)"}>
                    <span className="big-num" style={{ fontSize: 26, fontWeight: 800 }}>{ins.collectionRate}%</span>
                  </Ring>
                  <p className="sub" style={{ fontSize: 17 }}>
                    {t(`हर ₹100 उधार में से ₹${ins.collectionRate} वापस आए।`, `Out of every ₹100 you lent, ₹${ins.collectionRate} came back.`)}
                    <br /><span className="foot">{ins.collectionRate >= 70 ? t("बहुत अच्छा", "Very good") : ins.collectionRate >= 40 ? t("ठीक, और वसूली करें", "Okay, collect a bit more") : t("कम है, याद दिलाएँ", "Low, send reminders")}</span>
                  </p>
                </div>
              )}
            </section>

            <section className="card" aria-label="Who owes most">
              <div className="headline" style={{ marginBottom: 6 }}>{t("किसका कितना बाकी", "Who owes how much")}</div>
              {ins.top.length === 0 ? <p className="sub">{t("किसी का बाकी नहीं 🎉", "Nobody owes anything")}</p> : (
                <div className="stack" style={{ gap: 4 }}>
                  {ins.top.slice(0, 6).map((x) => (
                    <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="hbar press" aria-label={`${x.name} ${rupees(x.balance)}`}>
                      <span style={{ fontWeight: 600, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
                      <span className="track"><span className="fill" style={{ display: "block", width: `${Math.max(6, (x.balance / maxDue) * 100)}%` }} /></span>
                      <span className="amt" style={{ fontSize: 15 }}>{rupees(x.balance)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          {ins.late.length > 0 && (
            <section aria-label="Late payers">
              <div className="section-h"><span>{t("2 हफ़्ते से नहीं दिया", "Not paid for 2+ weeks")}</span></div>
              <div className="inset">
                {ins.late.map((x) => (
                  <Link key={x.name} href={`/customer?name=${encodeURIComponent(x.name)}`} className="row press">
                    <Avatar name={x.name} />
                    <span className="grow">
                      <span className="t" style={{ display: "block" }}>{x.name}</span>
                      <span className="s" style={{ display: "block" }}>{x.lastPaidDays === null ? t("अभी तक कोई पेमेंट नहीं", "Never paid yet") : t(`आख़िरी पेमेंट ${x.lastPaidDays} दिन पहले`, `Last paid ${x.lastPaidDays} days ago`)}</span>
                    </span>
                    <span className="amt due">{rupees(x.balance)}</span>
                    <Trend change={x.change7} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="card" aria-label="Glossary">
            <div className="headline" style={{ marginBottom: 10 }}>{t("इन शब्दों का मतलब", "What these words mean")}</div>
            <ul className="say-simple" style={{ marginTop: 0 }}>
              <li><span><b>{t("उधार", "Udhaar")}</b> · {t("सामान आज दिया, पैसे बाद में मिलेंगे।", "Goods given today, money comes later.")}</span></li>
              <li><span><b>{t("बाकी", "Due")}</b> · {t("जो पैसे लोगों को अभी देने हैं।", "Money people still have to pay you.")}</span></li>
              <li><span><b>{t("ढेर बढ़ना ▲", "Pile going up ▲")}</b> · {t("दिए से कम वापस आया। यह अच्छा नहीं।", "Less came back than went out. Not good.")}</span></li>
              <li><span><b>{t("ढेर घटना ▼", "Pile going down ▼")}</b> · {t("वापस ज़्यादा आया। यह अच्छा है।", "More came back than went out. Good.")}</span></li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
