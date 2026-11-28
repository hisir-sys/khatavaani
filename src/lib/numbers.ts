// Hindi / Hinglish / English number words -> numbers.
// Covers 0-99 in Latin and Devanagari, sau, hazaar, lakh, dedh, dhai, sawa, saade, paune.
import { canonDev } from "./text";

export const LATIN_WORDS =
  ("shunya ek do teen char paanch chhe saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnis " +
    "bees ikkis baais teis chaubis pachchis chhabbis sattais atthais unattis tees iktis battis taintis chauntis paintis " +
    "chhattis saintis adtis untalis chalis iktalis bayalis taintalis chauvalis paintalis chhiyalis saintalis adtalis " +
    "unchas pachas ikyavan baavan tirpan chauvan pachpan chhappan sattavan atthavan unsath saath iksath baasath tirsath " +
    "chausath painsath chhiyasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar " +
    "chhihattar satattar athattar unyasi assi ikyasi bayasi tirasi chaurasi pachasi chhiyasi sattasi atthasi nawasi " +
    "nabbe ikyanve baanve tiranve chauranve panchanve chhiyanve sattanve atthanve ninyanve").split(" ");

export const DEVANAGARI_WORDS =
  ("शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस " +
    "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तेंतीस चौंतीस पैंतीस " +
    "छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस " +
    "उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ " +
    "छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी " +
    "अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे " +
    "चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे").split(" ");

const EXTRA: Record<string, number> = {
  zero: 0, shunay: 0, panch: 5, pach: 5, chhah: 6, chah: 6, che: 6, chhah_: 6, nao: 9, gyaarah: 11, baarah: 12,
  pandra: 15, unees: 19, bis: 20, ikkees: 21, pachchees: 25, pachis: 25, tis: 30, chalees: 40, pachaas: 50,
  sath: 60, assee: 80, nabbey: 90, ninanve: 99, "छः": 6, "छ": 6, "छे": 6, "पांच": 5,
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const NUM = new Map<string, number>();
LATIN_WORDS.forEach((w, i) => NUM.set(w, i));
DEVANAGARI_WORDS.forEach((w, i) => NUM.set(canonDev(w), i));
Object.entries(EXTRA).forEach(([w, v]) => NUM.set(canonDev(w), v));

// "do", "ek", "saath" are also ordinary words ("likh do", "saath"): they only count next to a multiplier / currency.
const AMBIGUOUS = new Set(["ek", "do", "saath", "sath", "एक", "दो"]);

const MUL = new Map<string, number>();
["sau", "सौ", "hundred"].forEach((w) => MUL.set(canonDev(w), 100));
["hazaar", "hazar", "hajar", "hajaar", "हजार", "thousand"].forEach((w) => MUL.set(canonDev(w), 1000));
["lakh", "lac", "lakhs", "लाख"].forEach((w) => MUL.set(canonDev(w), 100000));

const FRAC = new Map<string, number>();
["dedh", "derh", "डेढ"].forEach((w) => FRAC.set(canonDev(w), 1.5));
["dhai", "dhaai", "ढाई"].forEach((w) => FRAC.set(canonDev(w), 2.5));
["sawa", "sava", "सवा"].forEach((w) => FRAC.set(canonDev(w), 1.25));
const HALF = new Set(["saade", "sade", "साढे"].map(canonDev)); // saade teen = 3.5
const LESS = new Set(["paune", "poune", "पौने"].map(canonDev)); // paune do = 1.75

export const CURRENCY = new Set(
  ["rupaye", "rupaiye", "rupay", "rupee", "rupees", "rs", "inr", "rupye", "rupe", "रुपये", "रुपए", "रूपये", "रुपया", "रुपयों"].map(canonDev),
);
const UNIT = new Set(
  ["kilo", "kg", "litre", "liter", "ltr", "gram", "gm", "packet", "pkt", "dozen", "darjan", "bori", "peti", "piece", "pcs", "cup", "glass", "किलो", "लीटर", "ग्राम", "पैकेट", "दर्जन"].map(canonDev),
);
const PARTICLE = new Set(["ko", "ne", "को", "ने"]);

type Tok =
  | { k: "num"; v: number; amb: boolean }
  | { k: "mul"; v: number }
  | { k: "frac"; v: number }
  | { k: "half" }
  | { k: "less" };

function classify(tok: string): Tok | null {
  if (!tok) return null;
  if (/^\d+(\.\d+)?$/.test(tok)) return { k: "num", v: parseFloat(tok), amb: false };
  if (NUM.has(tok)) return { k: "num", v: NUM.get(tok)!, amb: AMBIGUOUS.has(tok) };
  if (MUL.has(tok)) return { k: "mul", v: MUL.get(tok)! };
  if (FRAC.has(tok)) return { k: "frac", v: FRAC.get(tok)! };
  if (HALF.has(tok)) return { k: "half" };
  if (LESS.has(tok)) return { k: "less" };
  return null;
}

export const isNumberToken = (tok: string) => classify(tok) !== null;

/** Hindi/Devanagari word for 0-99 -> value (or null). */
export function wordToNumber(word: string): number | null {
  const v = NUM.get(canonDev(word.toLowerCase()));
  return v === undefined || v > 99 ? null : v;
}

export function numberToWord(n: number, script: "latin" | "devanagari" = "latin"): string {
  return (script === "latin" ? LATIN_WORDS : DEVANAGARI_WORDS)[n];
}

interface Run {
  start: number;
  end: number; // exclusive
  value: number;
  hasDigit: boolean;
}

function evalRun(toks: string[]): number {
  let total = 0;
  let cur = 0;
  let mod = 0;
  for (const raw of toks) {
    const c = classify(raw)!;
    if (c.k === "num") {
      cur += c.v + mod;
      mod = 0;
    } else if (c.k === "frac") cur += c.v;
    else if (c.k === "half") mod = 0.5;
    else if (c.k === "less") mod = -0.25;
    else if (c.v === 100) cur = (cur || 1) * 100;
    else {
      total += (cur || 1) * c.v;
      cur = 0;
    }
  }
  return Math.round(total + cur);
}

function buildRuns(tokens: string[]): Run[] {
  const runs: Run[] = [];
  let i = 0;
  while (i < tokens.length) {
    let j = i;
    while (j < tokens.length) {
      const c = classify(tokens[j]);
      if (!c) break;
      if (c.k === "num" && c.amb) {
        const nxt = classify(tokens[j + 1] ?? "");
        const ok = (nxt && nxt.k === "mul") || CURRENCY.has(tokens[j + 1] ?? "");
        if (!ok) break;
      }
      j++;
    }
    if (j === i) {
      i++;
      continue;
    }
    const slice = tokens.slice(i, j);
    runs.push({ start: i, end: j, value: evalRun(slice), hasDigit: slice.some((t) => /^\d/.test(t)) });
    i = j;
  }
  return runs;
}

/** Pick the rupee amount from normalised tokens. Returns 0 if none found. */
export function findAmount(tokens: string[]): number {
  const runs = buildRuns(tokens).filter((r) => r.value > 0);
  if (!runs.length) return 0;
  const nearCurrency = runs.find(
    (r) => CURRENCY.has(tokens[r.end] ?? "") || (r.start > 0 && CURRENCY.has(tokens[r.start - 1])),
  );
  if (nearCurrency) return nearCurrency.value;
  const ok = runs.filter(
    (r) => !UNIT.has(tokens[r.end] ?? "") && !(!r.hasDigit && PARTICLE.has(tokens[r.end] ?? "")),
  );
  return (ok.find((r) => r.hasDigit) ?? ok[0])?.value ?? 0;
}

/** Convenience for tests / typed input: amount in a free phrase. */
export function parseNumberPhrase(text: string, normFn: (s: string) => string): number {
  return findAmount(normFn(text).split(" "));
}
