import { describe, expect, it } from "vitest";
import { handleUtterance, type LedgerPort, type Pending } from "../src/lib/assistant";
import { DAY, buildInsights, customerSeries, dailySeries, explain, startOfDay } from "../src/lib/insights";
import { makeEvent, type EventInput, type LedgerData } from "../src/lib/ledger";
import { askAI, providerFor } from "../src/lib/llm";

// Midday today: the QA layer reads the real clock, so tests are anchored to it instead of a fixed date.
const NOW = startOfDay(Date.now()) + 12 * 3600_000;
const ago = (d: number) => NOW - d * DAY;

async function build(rows: [string, "CREDIT" | "PAYMENT", number, number][]): Promise<LedgerData> {
  const data: LedgerData = { customers: [], events: [] };
  for (const [name, type, amt, daysAgo] of rows) {
    if (!data.customers.some((c) => c.name === name)) data.customers.push({ name });
    const input: EventInput = { name, type, delta: (type === "CREDIT" ? 1 : -1) * amt * 100, ts: ago(daysAgo) };
    data.events.push(await makeEvent(data.events.at(-1), input));
  }
  return data;
}

describe("insights", () => {
  it("I01 outstanding, flows and collection rate", async () => {
    const d = await build([["Ramesh", "CREDIT", 500, 20], ["Ramesh", "PAYMENT", 200, 3], ["Sunita", "CREDIT", 300, 2], ["Imran", "CREDIT", 100, 0]]);
    const i = buildInsights(d, NOW);
    expect(i.outstanding).toBe(700);
    expect(i.debtors).toBe(3);
    expect(i.week.given).toBe(400);
    expect(i.week.got).toBe(200);
    expect(i.week.net).toBe(200);
    expect(i.month.given).toBe(900);
    expect(i.collectionRate).toBe(22);
  });
  it("I02 reversed entries do not count as given or received", async () => {
    const d = await build([["Ramesh", "CREDIT", 500, 2]]);
    const target = d.events[0];
    d.events.push(await makeEvent(target, { name: "Ramesh", type: "REVERSAL", delta: -target.delta, reverses: target.id, ts: ago(1) }));
    const i = buildInsights(d, NOW);
    expect(i.outstanding).toBe(0);
    expect(i.week.given).toBe(0);
    expect(i.level).toBe("good");
  });
  it("I03 daily series is oldest-first, ends at today's outstanding", async () => {
    const d = await build([["Ramesh", "CREDIT", 500, 5], ["Ramesh", "PAYMENT", 200, 1]]);
    const s = dailySeries(d.events, 7, NOW);
    expect(s).toHaveLength(7);
    expect(s[0].start).toBe(startOfDay(ago(6)));
    expect(s[6].outstanding).toBe(300);
    expect(s[1].outstanding).toBe(500);
    expect(s[0].outstanding).toBe(0);
    expect(s[5].got).toBe(200);
  });
  it("I04 a customer who paid more than owed does not reduce the total owed by others", async () => {
    const d = await build([["Ramesh", "CREDIT", 100, 3], ["Meena", "CREDIT", 100, 3], ["Meena", "PAYMENT", 300, 1]]);
    const i = buildInsights(d, NOW);
    expect(i.outstanding).toBe(100);
    expect(i.advance).toBe(200);
  });
  it("I05 level: shrinking pile is good, fast growth is care", async () => {
    const good = buildInsights(await build([["A", "CREDIT", 500, 20], ["A", "PAYMENT", 400, 1]]), NOW);
    expect(good.level).toBe("good");
    const care = buildInsights(await build([["A", "CREDIT", 100, 20], ["A", "CREDIT", 900, 1]]), NOW);
    expect(care.level).toBe("care");
    expect(buildInsights({ customers: [], events: [] }, NOW).level).toBe("empty");
  });
  it("I06 late customers are flagged after 14 days without paying", async () => {
    const d = await build([["Old", "CREDIT", 300, 30], ["New", "CREDIT", 300, 2]]);
    const i = buildInsights(d, NOW);
    expect(i.late.map((x) => x.name)).toEqual(["Old"]);
    expect(i.top[0].lastPaidDays).toBeNull();
  });
  it("I07 change over 7 days per customer, and customer sparkline", async () => {
    const d = await build([["Ramesh", "CREDIT", 400, 10], ["Ramesh", "CREDIT", 100, 2]]);
    const i = buildInsights(d, NOW);
    expect(i.top[0].change7).toBe(100);
    const s = customerSeries(d.events, "ramesh", 14, NOW);
    expect(s[s.length - 1]).toBe(500);
    expect(s[0]).toBe(0);
    expect(s[3]).toBe(400); // the credit from 10 days ago
  });
  it("I08 explanation is plain language in both scripts and always has a tip", async () => {
    const e = explain(buildInsights(await build([["Ramesh", "CREDIT", 740, 2]]), NOW));
    expect(e.lines.length).toBeGreaterThan(1);
    expect(e.lines[0].en).toMatch(/₹740/);
    expect(e.lines[0].hi).toMatch(/₹740/);
    expect(e.tip.en.length).toBeGreaterThan(5);
  });
});

function chat(data: LedgerData, llmKey?: string) {
  const port: LedgerPort = {
    data: () => data,
    addCustomer: (n) => (data.customers.some((c) => c.name === n) ? false : (data.customers.push({ name: n }), true)),
    addEvent: async (i) => {
      const e = await makeEvent(data.events.at(-1), i);
      data.events.push(e);
      return e;
    },
  };
  let pending: Pending | null = null;
  return async (s: string, lang: "hi-IN" | "en-IN" = "en-IN") => {
    const r = await handleUtterance(s, null, { lang, port, llmKey }, pending);
    pending = r.choices || r.free ? { choices: r.choices, free: r.free } : null;
    return r;
  };
}

const sample = () =>
  build([
    ["Ramesh", "CREDIT", 740, 20], ["Ramesh", "PAYMENT", 200, 10], ["Meena", "CREDIT", 300, 6], ["Meena", "PAYMENT", 300, 3],
    ["Rakesh", "CREDIT", 450, 5], ["Sunita", "CREDIT", 520, 4],
  ]);

describe("questions the app answers without any AI key", () => {
  const cases: [string, string, RegExp][] = [
    ["Q01 top debtor (en)", "Who owes me the most?", /Ramesh owes the most: ₹540/],
    ["Q02 top debtor (hinglish)", "Sabse zyada udhaar kiska hai?", /Ramesh owes the most/],
    ["Q03 total due", "What is the total due?", /Total due is ₹1,510/],
    ["Q04 total due (hinglish)", "Kul kitna baaki hai?", /Total due is ₹1,510/],
    ["Q05 count", "How many customers owe me money?", /4 customers, and 3 of them owe/],
    ["Q06 week collected", "How much did I collect this week?", /you received ₹300/],
    ["Q07 week given", "Is hafte kitna udhaar diya?", /you gave ₹1,270/],
    ["Q08 health", "How is my business doing?", /Be careful|Okay|Looking good/],
    ["Q09 late", "Who has not paid for a long time?", /Ramesh/],
    ["Q10 trend for a customer", "Ramesh ka udhaar badh raha hai ya ghat raha hai?", /Ramesh owes ₹540/],
    ["Q11 last paid", "Ramesh ne last kab diya tha?", /Last paid 10 days ago/],
    ["Q12 calc plus", "240 plus 300", /540/],
    ["Q13 calc percent", "18 percent of 1000", /180/],
    ["Q14 calc mixed", "12 * 5 + 10", /70/],
    ["Q15 help (en)", "I do not understand", /Tap the big mic/],
    ["Q16 help (hi)", "मुझे समझ नहीं आया", /माइक/],
    ["Q17 help how to use", "how do I use this", /Tap the big mic/],
    ["Q18 greeting", "namaste", /Hello|नमस्ते/],
    ["Q19 who are you", "who are you", /KhataVaani/],
    ["Q20 time", "what time is it", /It is .*Today is/],
  ];
  for (const [name, q, re] of cases) {
    it(name, async () => {
      const say = chat(await sample());
      const r = await say(q, q.match(/[\u0900-\u097F]/) ? "hi-IN" : "en-IN");
      expect(r.text, q).toMatch(re);
      expect(r.tone).not.toBe("error");
    });
  }
  it("Q21 Hindi answer to a Hindi question", async () => {
    const say = chat(await sample());
    const r = await say("सबसे ज़्यादा उधार किसका है", "hi-IN");
    expect(r.text).toMatch(/सबसे ज़्यादा बाकी Ramesh का है/);
  });
  it("Q22 questions never change the ledger", async () => {
    const d = await sample();
    const n = d.events.length;
    const say = chat(d);
    for (const q of ["who owes the most", "total due", "how is my business", "240 plus 300", "help"]) await say(q);
    expect(d.events).toHaveLength(n);
  });
  it("Q23 a real entry sentence is still an entry, not a question", async () => {
    const d = await sample();
    const say = chat(d);
    const r = await say("Ramesh ko 100 rupaye udhaar likh do");
    expect(r.tone).toBe("ok");
    expect(d.events.at(-1)?.delta).toBe(10000);
  });
  it("Q24 'Ramesh ka hisaab' still answers one customer's balance", async () => {
    const say = chat(await sample());
    const r = await say("Ramesh ka hisaab batao");
    expect(r.balance).toBe(540);
  });
  it("Q25 outside the khata, with no key: says it cannot answer, key not set, saves nothing", async () => {
    const d = await sample();
    const say = chat(d);
    const r = await say("what is the capital of France");
    expect(r.tone).toBe("warn");
    expect(r.text).toMatch(/cannot answer/);
    expect(r.text).toMatch(/key not set/);
    expect(d.events).toHaveLength(6);
  });
  it("Q26 Hindi 'cannot answer' in Hindi", async () => {
    const say = chat(await sample());
    const r = await say("फ्रांस की राजधानी क्या है", "hi-IN");
    expect(r.text).toMatch(/नहीं दे सकता/);
  });
  it("Q27 a garbled money sentence is 'not understood', not 'cannot answer'", async () => {
    const say = chat(await sample());
    const r = await say("mmm 450 hmm", "en-IN");
    expect(r.tone).toBe("error");
  });
});

describe("optional AI key handling", () => {
  it("L01 provider detection by key prefix", () => {
    expect(providerFor("")).toBe("none");
    expect(providerFor("sk-ant-abc")).toBe("anthropic");
    expect(providerFor("sk-proj-abc")).toBe("openai");
  });
  it("L02 no key means no network call and a null answer", async () => {
    const orig = globalThis.fetch;
    let called = false;
    globalThis.fetch = (() => { called = true; return Promise.reject(new Error("no")); }) as typeof fetch;
    expect(await askAI("hello", "", "")).toBeNull();
    globalThis.fetch = orig;
    expect(called).toBe(false);
  });
  it("L03 with a key, an AI answer is shown and labelled; CANNOT_ANSWER falls back to the honest message", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: "Paris is the capital of France." } }] }), { status: 200 })) as typeof fetch;
    const say = chat(await sample(), "sk-test");
    const r = await say("what is the capital of France");
    expect(r.source).toBe("ai");
    expect(r.text).toMatch(/Paris/);
    globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: "CANNOT_ANSWER" } }] }), { status: 200 })) as typeof fetch;
    const r2 = await say("what will the weather be in 2040");
    expect(r2.text).toMatch(/cannot answer/);
    globalThis.fetch = orig;
  });
  it("L04 an AI-parsed entry is never saved without confirmation", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"intent":"CREDIT","name":"Ramesh","amount":75,"items":"tel"}' } }] }), { status: 200 })) as typeof fetch;
    const d = await sample();
    const say = chat(d, "sk-test");
    const r = await say("bhaiya 75 ka tel hua");
    expect(r.tone).toBe("ask");
    expect(d.events).toHaveLength(6);
    const done = await say("haan");
    expect(done.tone).toBe("ok");
    expect(d.events).toHaveLength(7);
    globalThis.fetch = orig;
  });
});
