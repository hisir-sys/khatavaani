/**
 * Text handling for Hindi / English / Hinglish speech transcripts.
 *
 * Chrome's hi-IN recogniser answers in Devanagari, en-IN answers in Latin, and
 * people type Hinglish. Everything is therefore folded into one phonetic Latin
 * "key" so that "रमेश", "Ramesh" and "Rameshh" meet in the middle.
 *
 * Pure functions only: no DOM, no React Native, no regex lookbehind or Unicode
 * property escapes (older Hermes builds do not support them).
 */

const VIRAMA = '्';
const ANUSVARA = 'ं';
const VISARGA = 'ः';
const NUKTA = '़';
const CHANDRABINDU = 'ँ';

const INDEP: Record<string, string> = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e',
};

const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};

const MATRA: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e',
};

const DEV_DIGITS = '०१२३४५६७८९';

interface Unit {
  pre: string;
  vowel: string;
  explicit: boolean;
  cluster: boolean;
  coda: string;
}

/** Transliterate one Devanagari word, applying a simple Hindi schwa-deletion rule. */
function translitWord(word: string): string {
  const cs = Array.from(word);
  const units: Unit[] = [];
  let i = 0;
  while (i < cs.length) {
    const ch = cs[i];
    if (INDEP[ch] !== undefined) {
      units.push({ pre: '', vowel: INDEP[ch], explicit: true, cluster: false, coda: '' });
      i++;
      continue;
    }
    if (CONS[ch] !== undefined) {
      let pre = CONS[ch];
      let cluster = false;
      i++;
      while (cs[i] === VIRAMA && i + 1 < cs.length && CONS[cs[i + 1]] !== undefined) {
        pre += CONS[cs[i + 1]];
        cluster = true;
        i += 2;
      }
      if (cs[i] === VIRAMA) {
        units.push({ pre, vowel: '', explicit: true, cluster, coda: '' });
        i++;
        continue;
      }
      const m = MATRA[cs[i]];
      if (m !== undefined) {
        units.push({ pre, vowel: m, explicit: true, cluster, coda: '' });
        i++;
        continue;
      }
      units.push({ pre, vowel: 'a', explicit: false, cluster, coda: '' });
      continue;
    }
    if (ch === ANUSVARA || ch === CHANDRABINDU || ch === VISARGA) {
      const add = ch === VISARGA ? 'h' : 'n';
      const last = units[units.length - 1];
      if (last) last.coda += add;
      else units.push({ pre: add, vowel: '', explicit: true, cluster: false, coda: '' });
      i++;
      continue;
    }
    // Anything else (stray Latin letter, danda ...) is passed through.
    units.push({ pre: ch, vowel: '', explicit: true, cluster: false, coda: '' });
    i++;
  }

  // Schwa deletion, right to left: drop the inherent "a" of a medial consonant
  // when the syllables on both sides still carry a vowel (kamla, shabnam, imran).
  const n = units.length;
  for (let k = n - 1; k >= 0; k--) {
    const u = units[k];
    if (u.explicit) continue;
    if (k === n - 1) {
      if (!u.cluster) u.vowel = ''; // "ramesh" loses the final a, "mitra" keeps it
      continue;
    }
    if (k === 0) continue;
    const prev = units[k - 1];
    const next = units[k + 1];
    if (prev.vowel !== '' && next.vowel !== '' && !/^[yv]/.test(next.pre)) u.vowel = '';
  }
  return units.map(u => u.pre + u.vowel + u.coda).join('');
}

/** Replace every Devanagari run in the string with its Latin transliteration. */
export function translit(s: string): string {
  return s.replace(/[ऀ-ॿ]+/g, run => translitWord(run));
}

/**
 * Light normalisation that keeps the script: lowercase, ASCII digits, no nukta,
 * no zero-width joiners, no punctuation, single spaces. Keeps ₹ and decimal points
 * that sit between digits.
 */
export function normalizeText(raw: string): string {
  let s = String(raw ?? '');
  try {
    s = s.normalize('NFC');
  } catch {
    /* very old engines: carry on */
  }
  s = s
    .replace(/[​-‍﻿]/g, '')
    .split(NUKTA).join('')
    .split(CHANDRABINDU).join(ANUSVARA)
    .replace(/[०-९]/g, c => String(DEV_DIGITS.indexOf(c)))
    .toLowerCase()
    .replace(/₹/g, ' ₹ ');
  // thousands separators: 1,200 and 1,20,000
  s = s.replace(/(\d),(?=\d)/g, '$1');
  // keep a dot only when it is a decimal point
  s = s.replace(/(\d)\.(?=\d)/g, '$1\u0001');
  s = s.replace(/[^a-z0-9ऀ-ॿ₹\u0001\s]/g, ' ');
  s = s.replace(/\u0001/g, '.');
  return s.replace(/\s+/g, ' ').trim();
}

/** Phonetic fold of already-Latin text. */
export function phon(latin: string): string {
  let s = latin.toLowerCase().replace(/[^a-z]/g, '');
  s = s
    .replace(/chh/g, 'C').replace(/ch/g, 'C')
    .replace(/sh/g, 'S').replace(/kh/g, 'K').replace(/gh/g, 'G')
    .replace(/th/g, 'T').replace(/dh/g, 'D').replace(/bh/g, 'B')
    .replace(/jh/g, 'J').replace(/ph/g, 'f')
    .replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k')
    .replace(/x/g, 'ks').replace(/c/g, 'k')
    .replace(/ee|ii/g, 'i').replace(/oo|uu/g, 'u');
  return s.replace(/(.)\1+/g, '$1');
}

/** Phonetic key of a single token in any supported script. */
export function foldToken(token: string): string {
  return phon(translit(normalizeText(token)));
}

/** Phonetic key of a phrase: tokens folded and joined without spaces. */
export function foldPhrase(text: string): string {
  return normalizeText(text)
    .split(' ')
    .map(foldToken)
    .join('');
}

/** Edit distance (Levenshtein). */
export function lev(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const d: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/** Build a Set of folded tokens from space separated spellings (any script). */
export function foldSet(...lists: string[]): Set<string> {
  const out = new Set<string>();
  for (const list of lists) {
    for (const w of normalizeText(list).split(' ')) {
      if (!w) continue;
      const f = foldToken(w);
      if (f) out.add(f);
    }
  }
  return out;
}

/** Capitalise the first letter of every Latin word; leave Devanagari alone. */
export function titleCase(s: string): string {
  return s
    .split(' ')
    .filter(Boolean)
    .map(w => (/^[a-z]/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}
