// Rules-first intent parser for Hindi / English / Hinglish. No API key, no network.
import { canonDev, cap, key, latin, lev, nkey, norm } from "./text";
import { findAmount, isNumberToken } from "./numbers";
import { LEDGER_HINT } from "./lexicon";
import type { Customer } from "./ledger";

export type Intent = "CREDIT" | "PAYMENT" | "BALANCE" | "DUES" | "UNDO" | "REMIND";

export interface Parsed {
  intent: Intent;
  amount: number;
  items: string;
  /** Capitalised Latin name guess ("" if none). */
  name: string;
  tokens: string[];
}

const R = (src: string) => new RegExp(canonDev(src));

const REMIND = R("yaad dila|yaad kara|remind|whatsapp|(message|msg|sandesh) bhej|याद दिला|याद करा|रिमाइंड|व्हाट्सएप|वाट्सएप|मैसेज भेज");
const UNDO = R("\\b(galat|undo|hatao|hata do|hatado|delete|rad kar|cancel last|remove last|mistake)\\b|गलत|हटाओ|हटा दो|रद्द");
const DUES = R("kiska kitna|kisko kitna|kis ka kitna|kisse kitna|sabka|sab ka|sabhi ka|\\bdues\\b|who owes|kaun kaun|kitne logon|baaki list|pending list|किसका कितना|किसको कितना|सबका|सब का|बकाया लिस्ट|किस किस");
const BALANCE = R("kitna udhaar|udhaar kitna|कितना उधार|उधार कितना|कितना udhaar|udhaar कितना|kitna उधार|उधार kitna|how much udhaar|how much debt|hisaab|hisab|balance|\\bowes?\\b|how much|kitna baaki|kitna baki|kitna bakaya|kitne baaki|baaki kitna|कितना बाकी|कितना बकाया|हिसाब|बैलेंस|बाकी कितना");
const ADVANCE = R("\\badvance\\b|एडवांस|अडवांस");
const CREDIT_STRONG = R("udhaar|udhar|उधार|\\bcredit\\b|\\bliya\\b|le gaya|le gayi|le gaye|ले गया|ले गए|ले गई|\\b(bought|took|buy)\\b|खरीदा|लिया");
const RECEIVE = R("\\b(jama|paid|pay|payment|received|chuka|chukaya|chukaye|returned|wapas|mile|mila|mili|mil gaye|mil gaya|mil gayi)\\b|जमा|चुका|चुकाए|वापस|मिले|मिला|मिली|मिल गए|मिल गया");
const GAVE = R("\\b(diye|diya|dia|diyaa|gave)\\b|दिए|दिये|दिया");
const WRITE = R("likh|\\badd\\b|jod|note|लिख|जोड");

const PARTICLES = new Set(["ko", "ne", "ka", "ki", "ke", "se", "को", "ने", "का", "की", "के", "से"].map(canonDev));
const HONOR = new Set(
  ["ji", "jee", "bhai", "bhaiya", "bhaisahab", "sahab", "sahib", "didi", "uncle", "aunty", "seth", "sethji", "जी", "भाई", "भैया", "साहब", "दीदी", "आंटी", "अंकल", "सेठ"].map(canonDev),
);

const STOP_WORDS =
  ("ko ne ka ki ke se me mein main aur and ya or hai hain hu ho kar karo karna kardo do de dena dedo diye diya dia liya liye likh likho likhna likhiye " +
    "udhaar udhar add credit jod jodo rupaye rupaiye rupee rupees rs inr paise rupya kitna kitne kiska kisko kisse kaun baaki baki bakaya hisaab hisab balance " +
    "batao bata bolo bol dikhao dikha sabka sab sabhi mera meri mere apna uska uski iska iski yeh ye woh wo aaj kal abhi pehle last galat hatao hata hatado " +
    "undo cancel delete yaad dila dilao remind reminder whatsapp message msg bhej bhejo mile mila mili jama paid pay payment received gave give owes owe " +
    "dues list please plz pls haan han ha nahi nahin yes no ok okay theek thik sahi what how much does did show tell me my the a an is are to for of from " +
    "about on in at it this that with bought took buy kharida le gaya gaye gayi wapas returned chuka chukaya naam naya new customer grahak khata ledger " +
    "account advance bhi bas ab fir phir total kul kuch sirf only note " +
    "को ने का की के से में और है हैं कर दो दे रुपये रुपए उधार लिख हिसाब कितना किसका बाकी बताओ बता याद दिला दिए दिया जमा मेरा आज कल गलत हटाओ " +
    "मिले मिला लिया जोड़ बकाया").split(" ");
const STOP = new Set<string>();
STOP_WORDS.forEach((w) => {
  STOP.add(canonDev(w));
  STOP.add(key(w));
});
const isStop = (tok: string) => STOP.has(tok) || STOP.has(key(tok));

export function validName(tok: string | undefined): tok is string {
  if (!tok || tok.length < 2) return false;
  if (/\d/.test(tok) || isStop(tok) || isNumberToken(tok)) return false;
  return key(tok).length >= 2;
}

export const toName = (tok: string) => cap(latin(tok).replace(/[^A-Za-z]/g, ""));

function skipHonor(tokens: string[], j: number) {
  while (j >= 0 && HONOR.has(tokens[j])) j--;
  return j;
}

const BEFORE = new Set(["paid", "pays", "pay", "owes", "owe", "bought", "took", "gave", "balance", "dues", "ledger", "account", "hisaab", "hisab", "udhaar", "udhar", "baaki"]);
const AFTER = new Set(["to", "for", "of", "from", "remind", "tell", "about", "against", "on"]);

export function extractName(tokens: string[]): string {
  // 1. Hinglish particles: "Ramesh ko ...", "Ramesh ne ...", "Ramesh ka ..."
  for (let i = 1; i < tokens.length; i++) {
    if (!PARTICLES.has(tokens[i])) continue;
    const j = skipHonor(tokens, i - 1);
    if (j >= 0 && validName(tokens[j])) return toName(tokens[j]);
  }
  // 2. English: "Ramesh paid 300", "Show Ramesh balance"
  for (let i = 1; i < tokens.length; i++) {
    if (!BEFORE.has(tokens[i])) continue;
    const j = skipHonor(tokens, i - 1);
    if (j >= 0 && validName(tokens[j])) return toName(tokens[j]);
  }
  // 3. English: "add 240 to Ramesh", "remind Ramesh"
  for (let i = 0; i < tokens.length - 1; i++) {
    if (AFTER.has(tokens[i]) && validName(tokens[i + 1])) return toName(tokens[i + 1]);
  }
  // 4. Shorthand: "Ramesh 240 udhaar"
  if (validName(tokens[0])) return toName(tokens[0]);
  return "";
}

function extractItems(tokens: string[]): string {
  const stop = new Set(["udhaar", "udhar", "उधार", "likh", "लिख", "likho", "add", "credit", "liya", "लिया", "de", "do", "kar", "diya", "diye", "hai", "ka", "ki", "ke", "के"].map(canonDev));
  const take = (from: number) => {
    const out: string[] = [];
    for (let i = from; i < tokens.length; i++) {
      if (stop.has(tokens[i]) || tokens[i] === "ko" || tokens[i] === "ne") break;
      out.push(tokens[i]);
    }
    return out.join(" ").slice(0, 60);
  };
  // "240 rupaye ka atta aur tel udhaar" / "240 rupees of atta"
  const cur = tokens.findIndex((t) => /^(rupaye|rupaiye|rupees|rupee|rs|रुपये|रुपए)$/.test(t));
  if (cur >= 0 && /^(ka|ki|ke|का|की|के|of|for)$/.test(tokens[cur + 1] ?? "")) {
    const s = take(cur + 2);
    if (s) return s;
  }
  // "bought atta and oil for 240"
  const b = tokens.findIndex((t) => t === "bought" || t === "took");
  if (b >= 0) {
    const f = tokens.indexOf("for", b);
    const s = tokens.slice(b + 1, f > b ? f : undefined).filter((t) => !/^\d+$/.test(t)).join(" ");
    if (s) return s.slice(0, 60);
  }
  return "";
}

/** Parse a normalised utterance (see norm()). Returns null when no intent is recognised. */
export function parseCommand(t: string, customers: Customer[] = []): Parsed | null {
  if (!t) return null;
  const tokens = t.split(" ");
  const amount = findAmount(tokens);
  const hasNe = tokens.includes("ne") || tokens.includes("ने");
  const hasKo = tokens.includes("ko") || tokens.includes("को");

  let intent: Intent | null = null;
  if (REMIND.test(t)) intent = "REMIND";
  else if (UNDO.test(t)) intent = "UNDO";
  else if (DUES.test(t)) intent = "DUES";
  else if (BALANCE.test(t) && !amount) intent = "BALANCE";
  else if (ADVANCE.test(t)) intent = hasKo && !hasNe ? "CREDIT" : "PAYMENT";
  else if (CREDIT_STRONG.test(t)) intent = "CREDIT";
  else if (RECEIVE.test(t)) intent = "PAYMENT";
  else if (GAVE.test(t)) intent = hasKo && !hasNe ? "CREDIT" : "PAYMENT";
  else if (WRITE.test(t)) intent = "CREDIT";
  else if (BALANCE.test(t)) intent = "BALANCE";
  if (!intent) return null;

  let name = extractName(tokens);
  // fall back to any token that exactly matches a saved customer
  if (!name) {
    for (const tok of tokens) {
      const hit = customers.find((c) => nkey(c.name) === nkey(tok));
      if (hit && !isNumberToken(tok) && !isStop(tok)) {
        name = hit.name;
        break;
      }
    }
  }
  // a slightly mis-heard saved name ("Rakesh" heard as "Rakes") still finds the customer
  if (!name) {
    for (const tok of tokens) {
      if (tok.length < 4 || isNumberToken(tok) || isStop(tok) || /\d/.test(tok)) continue;
      const k = nkey(tok);
      const hit = customers.find((c) => lev(k, nkey(c.name)) <= (k.length >= 6 ? 2 : 1));
      if (hit) {
        name = hit.name;
        break;
      }
    }
  }
  return { intent, amount, items: extractItems(tokens), name, tokens };
}

/**
 * Not a clear command but it looks like one: an amount plus a person, or a ledger word plus an amount.
 * The assistant asks "udhaar or payment?" instead of failing. Never used to save anything on its own.
 */
export function parseLoose(t: string, customers: Customer[] = []): Parsed | null {
  if (!t) return null;
  const tokens = t.split(" ");
  const amount = findAmount(tokens);
  if (!amount || amount <= 0) return null;
  let name = "";
  const hit = customers.find((c) => tokens.some((x) => x.length >= 3 && !isNumberToken(x) && lev(nkey(x), nkey(c.name)) <= 1));
  if (hit) name = hit.name;
  else if (LEDGER_HINT.test(t)) name = extractName(tokens);
  else return null;
  return { intent: "CREDIT", amount, items: extractItems(tokens), name, tokens };
}

export type NameMatch =
  | { kind: "exact"; name: string }
  | { kind: "close"; options: string[] }
  | { kind: "new"; name: string }
  | { kind: "none" };

/** Match a spoken name to saved customers. Exact -> use; close (typo/other speaker) -> ask; else new. */
export function resolveName(spoken: string, customers: Customer[]): NameMatch {
  if (!spoken) return { kind: "none" };
  const k = nkey(spoken);
  if (k.length < 2) return { kind: "none" };
  const keysOf = (c: Customer) => [nkey(c.name), ...c.name.split(" ").map(nkey)];
  const exact = customers.filter((c) => keysOf(c).includes(k));
  if (exact.length === 1) return { kind: "exact", name: exact[0].name };
  if (exact.length > 1) return { kind: "close", options: exact.map((c) => c.name).slice(0, 3) };
  const thr = k.length >= 6 ? 2 : k.length >= 4 ? 1 : 0;
  const scored = customers
    .map((c) => ({ c, d: Math.min(...keysOf(c).map((x) => lev(k, x))) }))
    .sort((a, b) => a.d - b.d);
  if (scored.length && scored[0].d <= thr) {
    // also offer plausible alternates one step further away ("Ramesh ya Rakesh?")
    const near = scored.filter((x) => x.d <= thr + 1 && x.d <= scored[0].d + 1).slice(0, 3);
    return { kind: "close", options: near.map((x) => x.c.name) };
  }
  return { kind: "new", name: cap(spoken.toLowerCase()) };
}

/** Pull a plausible name out of a short free answer ("Ramesh", "Ramesh ji"). */
export function nameFromFree(t: string): string {
  const tokens = t.split(" ");
  for (let i = 0; i < tokens.length; i++) if (validName(tokens[i])) return toName(tokens[i]);
  return "";
}

export { norm };
