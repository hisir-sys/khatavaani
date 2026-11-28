import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { handleUtterance, type LedgerPort, type Pending, type Reply } from "../src/lib/assistant";
import { balanceOf, makeEvent, verifyChain, type LedgerData, type LedgerEvent } from "../src/lib/ledger";
import { DEVANAGARI_WORDS, LATIN_WORDS, findAmount, numberToWord } from "../src/lib/numbers";
import { parseCommand } from "../src/lib/parser";
import { sha256, sha256Bytes } from "../src/lib/sha256";
import { key, latin, nkey, norm } from "../src/lib/text";

const amountOf = (s: string) => findAmount(norm(s).split(" "));
const parse = (s: string) => parseCommand(norm(s), [{ name: "Ramesh" }, { name: "Rakesh" }]);

// ---------- 1. Number words: 0-99 in Latin and Devanagari ----------
describe("number words", () => {
  it("has 100 words in each script", () => {
    expect(LATIN_WORDS).toHaveLength(100);
    expect(DEVANAGARI_WORDS).toHaveLength(100);
  });
  it("every Latin word 0-99 maps to its value (with a currency word)", () => {
    for (let n = 1; n <= 99; n++) expect(amountOf(`${numberToWord(n, "latin")} rupaye`), `latin ${n}`).toBe(n);
  });
  it("every Devanagari word 0-99 maps to its value (with a currency word)", () => {
    for (let n = 1; n <= 99; n++) expect(amountOf(`${numberToWord(n, "devanagari")} रुपये`), `dev ${n}`).toBe(n);
  });
});

const AMOUNTS: [string, string, number][] = [
  ["N01 digits", "Ramesh ne 300 diye", 300],
  ["N02 sau", "paanch sau rupaye", 500],
  ["N03 sau+digits", "teen sau pachas rupaye", 350],
  ["N04 hazaar", "do hazaar rupaye", 2000],
  ["N05 hazaar+sau", "do hazaar paanch sau", 2500],
  ["N06 dedh sau", "dedh sau rupaye", 150],
  ["N07 dhai sau", "dhai sau rupaye", 250],
  ["N08 sawa sau", "sawa sau rupaye", 125],
  ["N09 dedh hazaar", "dedh hazaar", 1500],
  ["N10 dhai hazaar", "dhai hazaar rupaye", 2500],
  ["N11 Devanagari sau", "तीन सौ रुपये", 300],
  ["N12 Devanagari dedh sau", "डेढ़ सौ रुपये", 150],
  ["N13 Devanagari dhai hazaar", "ढाई हज़ार रुपये", 2500],
  ["N14 Devanagari digits", "रमेश ने ३०० दिए", 300],
  ["N15 comma grouping", "Ramesh ko 1,200 rupaye udhaar", 1200],
  ["N16 ₹ symbol", "₹450 udhaar likh do", 450],
  ["N17 'do' is a verb here", "Ramesh ko 240 udhaar likh do", 240],
  ["N18 saade", "saade teen sau rupaye", 350],
  ["N19 paune", "paune do sau rupaye", 175],
  ["N20 English words", "two hundred fifty rupees", 250],
  ["N21 quantity is not the amount", "2 kilo atta 80 rupaye", 80],
  ["N22 ek sau", "ek sau pachas rupaye", 150],
];
describe("amounts", () => {
  it.each(AMOUNTS)("%s", (_l, text, want) => expect(amountOf(text)).toBe(want));
});

// ---------- 2. Intent parser: Hindi / English / Hinglish ----------
const CASES: [string, string, string, string | undefined, number | undefined][] = [
  // label, utterance, intent, name, amount
  ["U01 hinglish credit (README example)", "Ramesh ko 240 rupaye ka atta aur tel udhaar likh do", "CREDIT", "Ramesh", 240],
  ["U02 hinglish payment", "Ramesh ne 300 diye", "PAYMENT", "Ramesh", 300],
  ["U03 hinglish balance", "Ramesh ka hisaab batao", "BALANCE", "Ramesh", undefined],
  ["U04 dues", "Kiska kitna baaki hai?", "DUES", undefined, undefined],
  ["U05 undo", "Galat hai, hatao", "UNDO", undefined, undefined],
  ["U06 hindi credit", "रमेश को 240 रुपये का आटा उधार लिख दो", "CREDIT", "Ramesh", 240],
  ["U07 hindi payment", "रमेश ने 300 रुपये दिए", "PAYMENT", "Ramesh", 300],
  ["U08 hindi balance", "रमेश का हिसाब बताओ", "BALANCE", "Ramesh", undefined],
  ["U09 hindi dues", "किसका कितना बाकी है", "DUES", undefined, undefined],
  ["U10 hindi undo", "गलत है हटाओ", "UNDO", undefined, undefined],
  ["U11 english credit", "Add 500 rupees to Sunita for doodh", "CREDIT", "Sunita", 500],
  ["U12 english payment", "Imran paid 200 rupees", "PAYMENT", "Imran", 200],
  ["U13 english balance", "What is Ramesh balance", "BALANCE", "Ramesh", undefined],
  ["U14 english dues", "Who owes me money", "DUES", undefined, undefined],
  ["U15 english undo", "Undo the last entry", "UNDO", undefined, undefined],
  ["U16 english bought", "Sunita bought atta and oil for 240 rupees", "CREDIT", "Sunita", 240],
  ["U17 reminder hinglish", "Imran ko yaad dila do", "REMIND", "Imran", undefined],
  ["U18 reminder english", "Remind Sunita on WhatsApp", "REMIND", "Sunita", undefined],
  ["U19 reminder hindi", "सुनीता को याद दिलाओ", "REMIND", "Sunita", undefined],
  ["U20 payment with jama", "Sunita ke 200 jama karo", "PAYMENT", "Sunita", 200],
  ["U21 payment mile", "Imran se 150 rupaye mile", "PAYMENT", "Imran", 150],
  ["U22 'ko diye' means credit", "Ramesh ko 200 diye", "CREDIT", "Ramesh", 200],
  ["U23 udhaar liya", "Imran ne 100 udhaar liya", "CREDIT", "Imran", 100],
  ["U24 number words credit", "Sunita ko teen sau rupaye udhaar likh do", "CREDIT", "Sunita", 300],
  ["U25 honorific", "Ramesh ji ko 100 rupaye udhaar likh do", "CREDIT", "Ramesh", 100],
  ["U26 shorthand", "Imran 150 udhaar", "CREDIT", "Imran", 150],
  ["U27 balance kitna baaki", "Sunita ka kitna baaki hai", "BALANCE", "Sunita", undefined],
  ["U28 english balance of", "Balance of Imran", "BALANCE", "Imran", undefined],
  ["U29 credit no amount", "Ramesh ko udhaar likh do", "CREDIT", "Ramesh", 0],
  ["U30 gibberish", "aaj mausam bahut accha hai", "NONE", undefined, undefined],
  ["U31 greeting is not a command", "namaste", "NONE", undefined, undefined],
];
describe("intent parser", () => {
  it.each(CASES)("%s", (_l, text, intent, name, amount) => {
    const p = parse(text);
    if (intent === "NONE") return expect(p).toBeNull();
    expect(p, text).not.toBeNull();
    expect(p!.intent).toBe(intent);
    if (name !== undefined) expect(p!.name).toBe(name);
    if (amount !== undefined) expect(p!.amount).toBe(amount);
  });
  it("extracts items", () => {
    expect(parse("Ramesh ko 240 rupaye ka atta aur tel udhaar likh do")!.items).toBe("atta aur tel");
  });
});

// ---------- 3. Text helpers ----------
describe("transliteration", () => {
  it.each([
    ["रमेश", "ramesh"], ["राकेश", "rakesh"], ["सुनीता", "sunita"], ["संजय", "sanjay"], ["प्रिया", "priya"],
  ])("%s -> %s", (dev, lat) => expect(latin(dev)).toBe(lat));
  it("matches Devanagari and Latin spellings", () => {
    expect(key("रमेश")).toBe(key("Ramesh"));
    expect(key("सुनीता")).toBe(key("Suneeta"));
    expect(nkey("इमरान")).toBe(nkey("Imran"));
    expect(nkey("Kamla")).toBe(nkey("Kamala"));
  });
});

// ---------- 4. SHA-256 and hash chain ----------
describe("sha256", () => {
  it("pure-JS matches node crypto", async () => {
    for (const s of ["", "abc", "रमेश 240 रुपये", "x".repeat(55), "y".repeat(56), "z".repeat(64), "q".repeat(1000)]) {
      const want = createHash("sha256").update(s).digest("hex");
      expect(sha256Bytes(new TextEncoder().encode(s))).toBe(want);
      expect(await sha256(s)).toBe(want);
    }
  });
});

async function chain(n: number): Promise<LedgerEvent[]> {
  const ev: LedgerEvent[] = [];
  for (let i = 0; i < n; i++) {
    ev.push(await makeEvent(ev.at(-1), { name: "Ramesh", type: i % 3 === 2 ? "PAYMENT" : "CREDIT", delta: (i % 3 === 2 ? -1 : 1) * 10000 * (i + 1), ts: 1000 + i, clipHash: i === 1 ? "ab".repeat(32) : "" }));
  }
  return ev;
}
describe("hash chain", () => {
  it("verifies an intact chain", async () => expect((await verifyChain(await chain(6))).ok).toBe(true));
  it("detects an edited amount", async () => {
    const ev = await chain(6);
    ev[3] = { ...ev[3], delta: 1 };
    const r = await verifyChain(ev);
    expect(r.ok).toBe(false);
    expect(r.brokenIndex).toBe(3);
    expect(r.reason).toBe("hash");
  });
  it("detects a deleted entry in the middle", async () => {
    const ev = await chain(6);
    ev.splice(2, 1);
    const r = await verifyChain(ev);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("link");
  });
  it("detects reordering", async () => {
    const ev = await chain(4);
    [ev[1], ev[2]] = [ev[2], ev[1]];
    expect((await verifyChain(ev)).ok).toBe(false);
  });
  it("detects a swapped voice clip fingerprint", async () => {
    const ev = await chain(4);
    ev[1] = { ...ev[1], clipHash: "cd".repeat(32) };
    expect((await verifyChain(ev)).ok).toBe(false);
  });
  it("detects a clip whose bytes changed", async () => {
    const ev = await chain(3);
    const r = await verifyChain(ev, { clipHashOf: async (id) => (id === ev[1].id ? "00".repeat(32) : null) });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("clip");
  });
  it("detects truncation from the end using the checkpoint", async () => {
    const ev = await chain(5);
    const r = await verifyChain(ev.slice(0, 4), { checkpoint: { count: 5, hash: ev[4].hash } });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("truncated");
  });
  it("derives balances from events only", async () => {
    const ev = await chain(3); // +100, +200, -300
    expect(balanceOf(ev, "Ramesh")).toBe(0);
    expect(balanceOf(ev.slice(0, 2), "ramesh")).toBe(300);
  });
});

// ---------- 5. End-to-end conversations with an in-memory ledger ----------
function memory(names: string[] = []) {
  const data: LedgerData = { customers: names.map((name) => ({ name })), events: [] };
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
  const say = async (s: string, lang: "hi-IN" | "en-IN" = "en-IN"): Promise<Reply> => {
    const r = await handleUtterance(s, null, { lang, port }, pending);
    pending = r.choices || r.free ? { choices: r.choices, free: r.free } : null;
    return r;
  };
  return { data, say };
}

describe("conversation safety rules", () => {
  it("E01 saves a credit for a known customer and reads back the new balance", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("Ramesh ko 240 rupaye udhaar likh do");
    expect(r.tone).toBe("ok");
    expect(r.balance).toBe(240);
    expect(m.data.events).toHaveLength(1);
  });
  it("E02 balance accumulates and payments reduce it", async () => {
    const m = memory(["Ramesh"]);
    await m.say("Ramesh ko 540 rupaye udhaar likh do");
    await m.say("Ramesh ko 240 rupaye udhaar likh do");
    const r = await m.say("Ramesh ne 300 diye");
    expect(r.balance).toBe(480);
  });
  it("E03 new customer needs confirmation; 'nahi' saves nothing", async () => {
    const m = memory(["Ramesh"]);
    const ask = await m.say("Suresh ko 100 rupaye udhaar likh do");
    expect(ask.tone).toBe("ask");
    expect(m.data.events).toHaveLength(0);
    await m.say("nahi");
    expect(m.data.events).toHaveLength(0);
    expect(m.data.customers.map((c) => c.name)).not.toContain("Suresh");
  });
  it("E04 new customer confirmed with 'haan' is created and saved", async () => {
    const m = memory(["Ramesh"]);
    await m.say("Suresh ko 100 rupaye udhaar likh do");
    const r = await m.say("haan");
    expect(r.tone).toBe("ok");
    expect(m.data.events).toHaveLength(1);
    expect(m.data.customers.map((c) => c.name)).toContain("Suresh");
  });
  it("E05 close names ask 'Ramesh ya Rakesh?' and save nothing yet", async () => {
    const m = memory(["Ramesh", "Rakesh"]);
    const r = await m.say("Rames ko 100 rupaye udhaar likh do");
    expect(r.tone).toBe("ask");
    expect(r.text).toMatch(/Ramesh/);
    expect(r.text).toMatch(/Rakesh/);
    expect(m.data.events).toHaveLength(0);
    const done = await m.say("Rakesh");
    expect(done.name).toBe("Rakesh");
    expect(m.data.events[0].name).toBe("Rakesh");
  });
  it("E06 amounts above 5000 need a spoken yes", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("Ramesh ko 6000 rupaye udhaar likh do");
    expect(r.tone).toBe("warn");
    expect(m.data.events).toHaveLength(0);
    await m.say("haan");
    expect(m.data.events).toHaveLength(1);
  });
  it("E07 large amount cancelled with 'nahi'", async () => {
    const m = memory(["Ramesh"]);
    await m.say("Ramesh ko 9000 rupaye udhaar likh do");
    await m.say("nahi");
    expect(m.data.events).toHaveLength(0);
  });
  it("E08 missing amount asks, then saves the spoken answer", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("Ramesh ko udhaar likh do");
    expect(r.tone).toBe("ask");
    await m.say("teen sau");
    expect(m.data.events[0].delta).toBe(30000);
  });
  it("E09 undo is a reversal event, nothing is deleted", async () => {
    const m = memory(["Ramesh"]);
    await m.say("Ramesh ko 240 rupaye udhaar likh do");
    await m.say("galat hai hatao");
    expect(m.data.events).toHaveLength(2);
    expect(m.data.events[1].type).toBe("REVERSAL");
    expect(balanceOf(m.data.events, "Ramesh")).toBe(0);
    expect((await verifyChain(m.data.events)).ok).toBe(true);
  });
  it("E10 dues lists who owes", async () => {
    const m = memory(["Ramesh", "Imran"]);
    await m.say("Ramesh ko 500 rupaye udhaar likh do");
    await m.say("Imran ko 150 rupaye udhaar likh do");
    const r = await m.say("kiska kitna baaki hai");
    expect(r.rows?.map((x) => x.name)).toEqual(["Ramesh", "Imran"]);
  });
  it("E11 unknown speech saves nothing", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("aaj mausam bahut accha hai");
    expect(r.tone).toBe("warn"); // honest "I cannot answer that", nothing saved
    expect(r.text).toMatch(/cannot answer|नहीं दे सकता/);
    expect(m.data.events).toHaveLength(0);
  });
  it("E12 balance of an unknown name does not create a customer", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("Mukesh ka hisaab batao");
    expect(r.tone).toBe("warn");
    expect(m.data.customers).toHaveLength(1);
  });
  it("E13 reminder builds a WhatsApp link with the saved number", async () => {
    const m = memory(["Imran"]);
    m.data.customers[0].phone = "98765 43210";
    await m.say("Imran ko 150 rupaye udhaar likh do");
    const r = await m.say("Imran ko yaad dila do");
    expect(r.actions?.[0].href).toContain("wa.me/919876543210");
  });
  it("E14 Hindi (Devanagari) conversation round trip", async () => {
    const m = memory(["Ramesh"]);
    const r = await m.say("रमेश को 240 रुपये उधार लिख दो", "hi-IN");
    expect(r.text).toContain("जोड़े गए");
    expect(m.data.events).toHaveLength(1);
  });
});
