// Hindi / Hinglish text helpers: normalisation, Devanagari -> Latin, fuzzy matching.

/** Canonical Devanagari: composed form, nukta dropped, chandrabindu -> anusvara. */
export const canonDev = (s: string) =>
  s.normalize("NFC").replace(/\u093C/g, "").replace(/\u0901/g, "\u0902");

const V: Record<string, string> = {
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऋ": "ri",
};
const C: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ट": "t", "ठ": "th", "ड": "d",
  "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "f", "ब": "b", "भ": "bh",
  "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
};
const M: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ृ": "ri",
  "ं": "n", "ँ": "n", "ः": "h",
};

/** Devanagari -> Latin (approximate, enough for matching names). Latin passes through. */
export function latin(s: string): string {
  const cs = [...s.normalize("NFC")];
  let out = "";
  cs.forEach((ch, i) => {
    const next = cs[i + 1];
    if (C[ch]) {
      out += C[ch];
      // inherent 'a' only before another consonant or an anusvara
      if (next && (C[next] || next === "ं" || next === "ँ")) out += "a";
    } else if (V[ch]) out += V[ch];
    else if (M[ch]) out += M[ch];
    else if (ch !== "्" && ch !== "़") out += ch;
  });
  return out;
}

/** Phonetic key: "रमेश", "Ramesh", "Rameysh" -> comparable strings. */
export function key(s: string): string {
  return latin(s)
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/aa+/g, "a")
    .replace(/ee+|ii+/g, "i")
    .replace(/oo+|uu+/g, "u")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/z/g, "j")
    .replace(/ck/g, "k")
    .replace(/([a-z])\1+/g, "$1");
}

/** Name key for fuzzy matching: like key() but ignores medial "a" (schwa), so "इमरान" ~ "Imran", "Kamla" ~ "Kamala". */
export const nkey = (s: string) => key(s).replace(/(?<=.)a/g, "");

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
export const capName = (s: string) => s.trim().split(/\s+/).map(cap).join(" ");

/** Levenshtein edit distance. */
export function lev(a: string, b: string): number {
  const d = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    let p = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = t;
    }
  }
  return d[b.length];
}

/** Normalise an utterance: lowercase, ascii digits, no punctuation, no thousand commas. */
export function norm(s: string): string {
  return canonDev(s)
    .replace(/[०-९]/g, (c) => String("०१२३४५६७८९".indexOf(c)))
    .replace(/₹/g, " rs ")
    .toLowerCase()
    .replace(/\brs\.?\s*/g, "rs ")
    .replace(/(\d),(?=\d{2,3}\b)/g, "$1")
    .replace(/(\d)([a-z\u0900-\u097F])/g, "$1 $2")
    .replace(/([a-z\u0900-\u097F])(\d)/g, "$1 $2")
    .replace(/[,।?!;:"“”‘’()[\]]/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const YES = (t: string) =>
  /\b(haan|han|haa|ha|yes|yeah|yep|ok|okay|theek|thik|sahi|save|confirm)\b|हाँ|हां|हा |हा$|ठीक|सही/.test(t);
export const NO = (t: string) =>
  /\b(nahi|nahin|nahii|no|nope|cancel|ruko|mat|stop)\b|नहीं|नही|रुको|रद्द/.test(t);
