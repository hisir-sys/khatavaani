import { describe, expect, it } from "vitest";
import { fixSpeech } from "../src/lib/lexicon";
import { norm, } from "../src/lib/text";
import { parseCommand, parseLoose } from "../src/lib/parser";
import type { Customer } from "../src/lib/ledger";

const P = (s: string, c: Customer[] = []) => parseCommand(fixSpeech(norm(s)), c);
const cust = (...n: string[]) => n.map((name) => ({ name })) as unknown as Customer[];

describe("lexicon: credit / udhaar / debt words", () => {
  const credit: [string, number, string][] = [
    ["Ramesh ko 240 udhari likh do", 240, "Ramesh"],
    ["Ramesh ko 240 uthar likh do", 240, "Ramesh"],
    ["रमेश को 240 उधारी लिख दो", 240, "Ramesh"],
    ["रमेश को दो सौ चालीस उद्धार लिख दो", 240, "Ramesh"],
    ["Suresh ko 500 ka debt likh do", 500, "Suresh"],
    ["add 500 debt for Suresh", 500, "Suresh"],
    ["Suresh ka 500 karz likho", 500, "Suresh"],
    ["सुरेश को 500 का कर्ज लिख दो", 500, "Suresh"],
    ["Imran ko 150 loan likh do", 150, "Imran"],
    ["Imran took 150 on credit", 150, "Imran"],
    ["Imran borrowed 150", 150, "Imran"],
    ["Ramesh ko 500 advance diya", 500, "Ramesh"],
    ["रमेश को 500 एडवांस दिया", 500, "Ramesh"],
  ];
  for (const [s, amt, name] of credit)
    it(`credit: ${s}`, () => {
      const p = P(s);
      expect(p?.intent).toBe("CREDIT");
      expect(p?.amount).toBe(amt);
      expect(p?.name).toBe(name);
    });
});

describe("lexicon: payment / advance / settling words", () => {
  const pay: [string, number, string][] = [
    ["Ramesh ne 300 payment kiya", 300, "Ramesh"],
    ["Ramesh ne 300 peyment diya", 300, "Ramesh"],
    ["रमेश ने 300 पेमेंट किया", 300, "Ramesh"],
    ["रमेश ने तीन सो रुपये भुगतान किए", 300, "Ramesh"],
    ["Ramesh ne 300 gpay kiye", 300, "Ramesh"],
    ["Ramesh ne 300 phonepe kiye", 300, "Ramesh"],
    ["Ramesh ne 500 advance diya", 500, "Ramesh"],
    ["Ramesh ne 500 advance diye", 500, "Ramesh"],
    ["रमेश ने 500 एडवांस दिए", 500, "Ramesh"],
    ["Sunita ne 200 lautaya", 200, "Sunita"],
    ["Sunita ne 200 chukta kiye", 200, "Sunita"],
    ["Sunita paid 200", 200, "Sunita"],
    ["Sunita repaid 200", 200, "Sunita"],
    ["Sunita deposited 200", 200, "Sunita"],
    ["Sunita ne do sau jama kiye", 200, "Sunita"],
    ["received 200 from Sunita", 200, "Sunita"],
  ];
  for (const [s, amt, name] of pay)
    it(`payment: ${s}`, () => {
      const p = P(s);
      expect(p?.intent).toBe("PAYMENT");
      expect(p?.amount).toBe(amt);
      expect(p?.name).toBe(name);
    });
});

describe("lexicon: questions about debt", () => {
  it("how much debt does Ramesh have -> BALANCE", () => expect(P("how much debt does Ramesh have")?.intent).toBe("BALANCE"));
  it("Ramesh ka kitna udhar -> BALANCE", () => expect(P("Ramesh ka kitna udhar hai")?.intent).toBe("BALANCE"));
  it("रमेश का कितना उधारी है -> BALANCE", () => expect(P("रमेश का कितना उधारी है")?.intent).toBe("BALANCE"));
});

describe("lexicon: safe on ordinary words", () => {
  it("'so' stays 'so' away from numbers", () => expect(fixSpeech("so what")).toBe("so what"));
  it("'teen so' becomes 'teen sau'", () => expect(fixSpeech("teen so rupaye")).toBe("teen sau rupaye"));
  it("numbers and names are untouched", () => expect(fixSpeech("ramesh 240")).toBe("ramesh 240"));
  it("empty string", () => expect(fixSpeech("")).toBe(""));
});

describe("fuzzy names and unclear kind", () => {
  it("a mis-heard saved name still resolves", () => {
    const p = P("Rakes ko 100 udhaar likh do", cust("Rakesh"));
    expect(p?.intent).toBe("CREDIT");
  });
  it("amount + saved person without a verb is 'loose'", () => {
    const t = fixSpeech(norm("Ramesh 240"));
    expect(parseCommand(t, cust("Ramesh"))).toBeNull();
    const l = parseLoose(t, cust("Ramesh"));
    expect(l?.amount).toBe(240);
    expect(l?.name).toBe("Ramesh");
  });
  it("plain chatter with no amount is not loose", () => expect(parseLoose(fixSpeech(norm("hello how are you")), [])).toBeNull());
});
