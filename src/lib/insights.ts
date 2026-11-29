// Statistics derived from the ledger (never stored). Pure functions, no browser APIs, fully testable.
// Everything is in rupees. "Outstanding" = what customers still owe (sum of positive balances).
import type { LedgerData, LedgerEvent } from "./ledger";

export const DAY = 86_400_000;

export const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export interface DayPoint {
  start: number;
  /** rupees given on udhaar that day */
  given: number;
  /** rupees received that day */
  got: number;
  /** total outstanding at the end of that day */
  outstanding: number;
}

export interface Flow {
  given: number;
  got: number;
  /** given - got. Positive = the udhaar pile grew. */
  net: number;
}

export interface DebtorStat {
  name: string;
  balance: number;
  /** balance now minus balance 7 days ago (positive = owes more than last week) */
  change7: number;
  /** whole days since the customer last paid (null = never paid) */
  lastPaidDays: number | null;
  /** whole days since any activity */
  lastActivityDays: number;
  /** owes money and has not paid for LATE_DAYS or more */
  late: boolean;
}

export type Level = "empty" | "good" | "ok" | "care";

export interface Insights {
  events: number;
  outstanding: number;
  debtors: number;
  advance: number;
  week: Flow;
  prevWeek: Flow;
  month: Flow;
  today: Flow;
  /** percent of udhaar given in the last 30 days that has come back (null if nothing was given) */
  collectionRate: number | null;
  level: Level;
  top: DebtorStat[];
  late: DebtorStat[];
  customersCount: number;
}

export const LATE_DAYS = 14;

const eff = (events: LedgerEvent[]) => {
  const reversed = new Set(events.filter((e) => e.type === "REVERSAL" && e.reverses).map((e) => e.reverses));
  return events.filter((e) => e.type !== "REVERSAL" && !reversed.has(e.id));
};

export function flow(events: LedgerEvent[], from: number, to: number): Flow {
  let given = 0;
  let got = 0;
  for (const e of eff(events)) {
    if (e.ts < from || e.ts >= to) continue;
    if (e.type === "CREDIT") given += e.delta / 100;
    else if (e.type === "PAYMENT") got += -e.delta / 100;
  }
  return { given, got, net: given - got };
}

const sortedByTime = (events: LedgerEvent[]) => [...events].sort((a, b) => a.ts - b.ts);
const key = (s: string) => s.toLowerCase();

/** Per-customer balance (rupees) of everything that happened strictly before `before`. */
function balancesBefore(events: LedgerEvent[], before: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) if (e.ts < before) m.set(key(e.name), (m.get(key(e.name)) ?? 0) + e.delta / 100);
  return m;
}

const owedSum = (m: Map<string, number>) => {
  let t = 0;
  for (const v of m.values()) if (v > 0) t += v;
  return t;
};

/** Daily series for the last `days` days (oldest first), including today. */
export function dailySeries(events: LedgerEvent[], days: number, now = Date.now()): DayPoint[] {
  const today = startOfDay(now);
  const first = today - (days - 1) * DAY;
  const sorted = sortedByTime(events);
  const bal = new Map<string, number>();
  let i = 0;
  while (i < sorted.length && sorted[i].ts < first) {
    bal.set(key(sorted[i].name), (bal.get(key(sorted[i].name)) ?? 0) + sorted[i].delta / 100);
    i++;
  }
  const real = eff(events);
  const out: DayPoint[] = [];
  for (let d = 0; d < days; d++) {
    const start = first + d * DAY;
    const end = start + DAY;
    while (i < sorted.length && sorted[i].ts < end) {
      bal.set(key(sorted[i].name), (bal.get(key(sorted[i].name)) ?? 0) + sorted[i].delta / 100);
      i++;
    }
    let given = 0;
    let got = 0;
    for (const e of real) {
      if (e.ts < start || e.ts >= end) continue;
      if (e.type === "CREDIT") given += e.delta / 100;
      else if (e.type === "PAYMENT") got += -e.delta / 100;
    }
    out.push({ start, given, got, outstanding: owedSum(bal) });
  }
  return out;
}

/** Merge a daily series into buckets of `size` days (for 30 and 90 day charts). The last bucket may be shorter. */
export function bucketize(series: DayPoint[], size: number): { start: number; given: number; got: number }[] {
  const out: { start: number; given: number; got: number }[] = [];
  for (let i = 0; i < series.length; i += size) {
    const part = series.slice(i, i + size);
    out.push({ start: part[0].start, given: part.reduce((s, p) => s + p.given, 0), got: part.reduce((s, p) => s + p.got, 0) });
  }
  return out;
}

/** Balance of one customer at the end of each of the last `days` days (oldest first). */
export function customerSeries(events: LedgerEvent[], name: string, days: number, now = Date.now()): number[] {
  const mine = sortedByTime(events.filter((e) => key(e.name) === key(name)));
  const today = startOfDay(now);
  const out: number[] = [];
  let bal = 0;
  let i = 0;
  const first = today - (days - 1) * DAY;
  while (i < mine.length && mine[i].ts < first) bal += mine[i++].delta / 100;
  for (let d = 0; d < days; d++) {
    const end = first + (d + 1) * DAY;
    while (i < mine.length && mine[i].ts < end) bal += mine[i++].delta / 100;
    out.push(bal);
  }
  return out;
}

export function debtorStats(data: LedgerData, now = Date.now()): DebtorStat[] {
  const names = new Map<string, string>();
  for (const c of data.customers) names.set(key(c.name), c.name);
  for (const e of data.events) if (!names.has(key(e.name))) names.set(key(e.name), e.name);
  const nowBal = balancesBefore(data.events, Infinity);
  const weekAgo = balancesBefore(data.events, now - 7 * DAY);
  const real = eff(data.events);
  const out: DebtorStat[] = [];
  for (const [k, name] of names) {
    const balance = nowBal.get(k) ?? 0;
    const mine = real.filter((e) => key(e.name) === k);
    const paid = mine.filter((e) => e.type === "PAYMENT").map((e) => e.ts);
    const lastPaid = paid.length ? Math.max(...paid) : null;
    const lastAny = mine.length ? Math.max(...mine.map((e) => e.ts)) : now;
    const lastPaidDays = lastPaid === null ? null : Math.max(0, Math.floor((startOfDay(now) - startOfDay(lastPaid)) / DAY));
    const lastActivityDays = Math.max(0, Math.floor((startOfDay(now) - startOfDay(lastAny)) / DAY));
    // "late" = owes money and the owed money is old: look at the oldest credit that is still unpaid in the simple FIFO sense
    const firstCredit = mine.filter((e) => e.type === "CREDIT").map((e) => e.ts).sort((a, b) => a - b)[0];
    const sinceBase = lastPaid ?? firstCredit ?? now;
    const idle = Math.floor((startOfDay(now) - startOfDay(sinceBase)) / DAY);
    out.push({
      name, balance, change7: balance - (weekAgo.get(k) ?? 0), lastPaidDays, lastActivityDays,
      late: balance > 0 && idle >= LATE_DAYS,
    });
  }
  return out;
}

export function buildInsights(data: LedgerData, now = Date.now()): Insights {
  const t0 = startOfDay(now);
  const stats = debtorStats(data, now);
  const owing = stats.filter((s) => s.balance > 0).sort((a, b) => b.balance - a.balance);
  const outstanding = owing.reduce((s, x) => s + x.balance, 0);
  const advance = stats.filter((s) => s.balance < 0).reduce((s, x) => s - x.balance, 0);
  const week = flow(data.events, t0 - 6 * DAY, t0 + DAY);
  const prevWeek = flow(data.events, t0 - 13 * DAY, t0 - 6 * DAY);
  const month = flow(data.events, t0 - 29 * DAY, t0 + DAY);
  const today = flow(data.events, t0, t0 + DAY);
  const collectionRate = month.given > 0 ? Math.min(100, Math.round((month.got / month.given) * 100)) : null;

  let level: Level;
  if (!data.events.length) level = "empty";
  else if (outstanding === 0 || week.net <= 0) level = "good";
  else if (week.net <= 0.15 * Math.max(outstanding, 1)) level = "ok";
  else level = "care";

  return {
    events: data.events.length, outstanding, debtors: owing.length, advance, week, prevWeek, month, today, collectionRate, level,
    top: owing, late: owing.filter((s) => s.late).sort((a, b) => b.balance - a.balance), customersCount: stats.length,
  };
}

// ---------- plain-language explanation (written so a child could follow it) ----------
const fmt = (n: number) => "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");

export interface Explain {
  level: Level;
  /** short headline */
  title: { hi: string; en: string };
  /** each line is one simple idea */
  lines: { hi: string; en: string }[];
  /** what to do next */
  tip: { hi: string; en: string };
}

export function explain(i: Insights): Explain {
  if (i.level === "empty") {
    return {
      level: "empty",
      title: { hi: "अभी कोई एंट्री नहीं", en: "No entries yet" },
      lines: [{ hi: "पहली एंट्री बोलिए, फिर यहाँ आपका हिसाब दिखेगा।", en: "Say your first entry and your numbers will show up here." }],
      tip: { hi: "बोलिए: “रमेश को 100 रुपये उधार लिख दो”", en: "Try: “Ramesh ko 100 rupaye udhaar likh do”" },
    };
  }
  const lines: Explain["lines"] = [];
  lines.push(
    i.outstanding > 0
      ? { hi: `लोगों को आपको ${fmt(i.outstanding)} देना है (${i.debtors} लोग)।`, en: `People owe you ${fmt(i.outstanding)} (${i.debtors} ${i.debtors === 1 ? "person" : "people"}).` }
      : { hi: "अभी किसी को आपको कुछ नहीं देना। बढ़िया!", en: "Nobody owes you anything right now. Great!" },
  );
  if (i.week.given || i.week.got) {
    lines.push({
      hi: `पिछले 7 दिन: आपने ${fmt(i.week.given)} उधार दिया और ${fmt(i.week.got)} वापस मिला।`,
      en: `Last 7 days: you gave ${fmt(i.week.given)} on udhaar and got ${fmt(i.week.got)} back.`,
    });
    lines.push(
      i.week.net > 0
        ? { hi: `उधार का ढेर ${fmt(i.week.net)} बढ़ा। जितना दिया उतना वापस नहीं आया।`, en: `The udhaar pile grew by ${fmt(i.week.net)}. More went out than came back.` }
        : i.week.net < 0
          ? { hi: `उधार का ढेर ${fmt(i.week.net)} घटा। वापस ज़्यादा आया, यह अच्छा है।`, en: `The udhaar pile shrank by ${fmt(i.week.net)}. More came back than went out. That is good.` }
          : { hi: "उधार का ढेर उतना ही रहा।", en: "The udhaar pile stayed the same." },
    );
  } else {
    lines.push({ hi: "पिछले 7 दिन में कोई लेन-देन नहीं हुआ।", en: "Nothing happened in the last 7 days." });
  }
  if (i.collectionRate !== null) {
    lines.push({
      hi: `हर ₹100 उधार में से करीब ₹${i.collectionRate} वापस आए।`,
      en: `Out of every ₹100 you lent, about ₹${i.collectionRate} came back.`,
    });
  }
  if (i.late.length) {
    const names = i.late.slice(0, 3).map((x) => x.name).join(", ");
    lines.push({ hi: `${names} ने 2 हफ़्ते से ज़्यादा से पैसे नहीं दिए।`, en: `${names} ${i.late.length === 1 ? "has" : "have"} not paid for over 2 weeks.` });
  }

  const title =
    i.level === "good" ? { hi: "सब ठीक है", en: "Looking good" }
    : i.level === "ok" ? { hi: "ठीक-ठाक, ध्यान रखें", en: "Okay, keep an eye on it" }
    : { hi: "सावधान रहें", en: "Be careful" };
  const tip =
    i.level === "care" || i.late.length
      ? { hi: `याद दिलाएँ: “${(i.late[0] ?? i.top[0])?.name ?? "रमेश"} को याद दिला दो”`, en: `Send a reminder: “${(i.late[0] ?? i.top[0])?.name ?? "Ramesh"} ko yaad dila do”` }
      : { hi: "ऐसे ही चलता रहे। हर उधार तुरंत लिख लें।", en: "Keep going. Write every udhaar down right away." };
  return { level: i.level, title, lines, tip };
}

/** A compact text snapshot for an AI model (names, balances and recent entries only). */
export function ledgerSnapshot(data: LedgerData, now = Date.now()): string {
  const i = buildInsights(data, now);
  const rows = i.top.slice(0, 15).map((s) => `${s.name}: owes ₹${Math.round(s.balance)}`).join("; ");
  const recent = data.events.slice(-12).map((e) => `${new Date(e.ts).toISOString().slice(0, 10)} ${e.name} ${e.type} ₹${Math.abs(e.delta / 100)}`).join("; ");
  return `Shop ledger (rupees). Total outstanding ₹${Math.round(i.outstanding)} across ${i.debtors} customers. Last 7 days: gave ₹${Math.round(i.week.given)}, received ₹${Math.round(i.week.got)}. ${rows ? "Balances: " + rows + "." : ""} ${recent ? "Recent: " + recent + "." : ""}`;
}
