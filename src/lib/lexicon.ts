// Speech vocabulary: maps the many ways a phone's speech engine (or a person) writes ledger words onto the
// canonical words the parser knows. Runs on already-normalised text (see norm()), token by token, so it is
// cheap and cannot change numbers or names. Covers Hindi, English and Hinglish.
import { canonDev } from "./text";

/** canonical word -> every spelling / mis-hearing that should become it */
export const SYNONYMS: Record<string, string[]> = {
  // udhaar / credit / debt
  udhaar: [
    "udhar", "udhari", "udhaari", "udhaaree", "uthar", "uthaar", "oodhar", "odhar", "udhaar", "udaar", "udhaaar",
    "debt", "debts", "deb", "karz", "karza", "karj", "karja", "loan", "borrowed", "borrow",
    "उधार", "उधारी", "उधर", "उद्धार", "उदार", "उधारि", "डेट", "देट", "डैट", "कर्ज", "कर्जा", "कर्जे", "लोन", "ऋण",
  ],
  // advance paid / taken
  advance: ["advance", "advanced", "advnce", "aadvance", "bayana", "baina", "एडवांस", "अडवांस", "ऐडवांस", "बयाना"],
  // payment / settling up
  payment: [
    "payment", "payments", "peyment", "paiment", "pement", "paymant", "pyment", "settle", "settled", "settlement", "cleared",
    "gpay", "googlepay", "phonepe", "paytm", "upi", "bhugtan", "bhugtaan", "chukta", "chukata", "lautaya", "lauta", "lautaye",
    "deposit", "deposited", "repay", "repaid", "payed", "paying",
    "पेमेंट", "पेमन्ट", "पेमेन्ट", "भुगतान", "चुकता", "लौटाया", "लौटाए", "लौटाये", "लौटा", "डिपॉजिट", "डिपोजिट", "जीपे", "फोनपे", "पेटीएम",
  ],
  received: ["receive", "receives", "recieved", "recived", "रिसीव", "रिसीवड"],
  owes: ["owed", "owing", "owe", "ओवज़", "ओज"],
  took: ["taken", "takes", "बारो", "बॉरो"],
  gave: ["give", "giving", "given"],
  diye: ["deya", "diyee", "diyay", "दीए", "दिय", "दिएं"],
  rupaye: ["rupaya", "rupaiya", "rupayye", "rupya", "rupay", "रुपैये", "रुपैया", "रुपय", "रूपए", "रूपये", "रुपया"],
  sau: ["सो", "सौं", "sao", "so"],
  likh: ["likhdo", "लिखदो", "likhna", "लिखना"],
  hatao: ["हटाइए", "hataiye", "hatadijiye", "हटा", "hata"],
  baaki: ["baki", "baqi", "baaqi", "bakaya", "बाक़ी", "बकाया", "बाकि"],
  hisaab: ["hisab", "hissab", "हिसाब", "हिसाब"],
};

const MAP = new Map<string, string>();
for (const [canon, list] of Object.entries(SYNONYMS)) {
  for (const w of list) MAP.set(canonDev(w.toLowerCase()), canon);
}
// "so" and "hata" are ordinary words; only map them when they cannot be mistaken (see AMBIG_ONLY_NEAR_NUMBER)
const AMBIG = new Set(["so", "सो", "hata", "हटा", "advanced", "lauta", "लौटा", "deposit", "borrow", "give", "giving", "given", "owe", "ऋण"]);
const NUM_BEFORE_SAU = new Set(["do", "teen", "char", "paanch", "panch", "chhe", "saat", "aath", "nau", "das", "ek", "दो", "तीन", "चार", "पांच", "पाँच", "छह", "सात", "आठ", "नौ", "दस", "एक", "डेढ़", "डेढ", "ढाई", "सवा", "दो", "dedh", "dhai", "sawa", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]);

export function fixSpeech(t: string): string {
  if (!t) return t;
  const toks = t.split(" ");
  const out = toks.map((tok, i) => {
    const k = canonDev(tok);
    const hit = MAP.get(k);
    if (!hit) return tok;
    if (AMBIG.has(k)) {
      // "so"/"सो" only means "sau" right after a small number; hata/lauta/deposit/borrow stay as they are unless next to a ledger clue
      if (hit === "sau") return NUM_BEFORE_SAU.has(canonDev(toks[i - 1] ?? "")) ? "sau" : tok;
      if (hit === "hatao") return toks.length <= 3 ? "hatao" : tok;
      if (hit === "gave") return /\d|ko|को/.test(toks.join(" ")) ? "gave" : tok;
      return hit;
    }
    return hit;
  });
  // multi-word clean-ups
  return out.join(" ").replace(/\bwapas\s+kiya\b|वापस\s+किया/g, "wapas").replace(/\s+/g, " ").trim();
}

/** Words that tell us a sentence is about the ledger even when no rule matched (used to ask instead of failing). */
export const LEDGER_HINT = /udhaar|payment|advance|jama|\b(diye|diya|mile|mila|paid|owes|took|gave|received)\b|दिए|दिया|मिले|मिला|जमा/;
