/**
 * Hindi / Hinglish / English number words -> numbers.
 *
 * Handles 0-99 in Latin and Devanagari, sau, hazaar, lakh, crore, the fractions
 * dedh (1.5), dhai (2.5), sawa (+0.25), paune (-0.25) and saadhe (+0.5), and
 * plain digits. "ek hazaar paanch sau" = 1500, "dhai sau" = 250, "sawa sau" = 125.
 */
import { foldToken, normalizeText } from './text';

// index = value (0..99). Each entry lists spellings in Latin and Devanagari.
const ONES: string[] = [
  'shunya zero sifar शून्य जीरो सिफर',
  'ek एक one',
  'do दो two',
  'teen tin तीन three',
  'chaar char चार four',
  'paanch panch paach पांच पाँच five',
  'chhe chhah chheh che cheh chah छह छः छे छै six',
  'saat sat सात seven',
  'aath ath आठ eight',
  'nau नौ nine',
  'das दस ten',
  'gyarah gyaarah igyarah ग्यारह eleven',
  'barah baarah बारह twelve',
  'terah terha तेरह thirteen',
  'chaudah chaudaha चौदह fourteen',
  'pandrah pandrha पंद्रह पन्द्रह fifteen',
  'solah sola सोलह sixteen',
  'satrah satraah सत्रह seventeen',
  'atharah attharah athaarah अठारह eighteen',
  'unnis unees unnees unis उन्नीस nineteen',
  'bees बीस twenty',
  'ikkis ikkees ekkis इक्कीस',
  'baais baees bais बाईस',
  'teis teees tayis तेईस',
  'chaubis chaubees चौबीस',
  'pachchis pachees pachis पच्चीस',
  'chhabbis chhabis chhabbees छब्बीस',
  'sattaais sattais satais सत्ताईस',
  'atthaais atthais athais अट्ठाईस अठाईस',
  'unatis unattis untis unatees उनतीस',
  'tees tis तीस thirty',
  'ikattis iktis ikatis इकतीस',
  'battis batees बत्तीस',
  'taintis tetis taintees तैंतीस',
  'chauntis chauntees chautis चौंतीस',
  'paintis painteesh pentis पैंतीस',
  'chhattis chhatis छत्तीस',
  'saintis saitis saintees सैंतीस',
  'adtis artis adhtis अड़तीस',
  'unchalis untalis unchaalis उनतालीस उनचालीस',
  'chalis chaalis चालीस forty',
  'iktalis ikatalis iktaalis इकतालीस',
  'bayalis byalis bayaalis बयालीस',
  'taintalis tetalis taintaalis तैंतालीस तिरतालीस',
  'chauvalis chavalis chauvaalis चौवालीस चौंतालीस',
  'paintalis paitalis paintaalis पैंतालीस',
  'chhiyalis chiyalis chhiyaalis छियालीस',
  'saintalis saitalis saintaalis सैंतालीस',
  'adtalis artalis adtaalis अड़तालीस',
  'unchas unanchas unnchaas उनचास',
  'pachas pachaas पचास fifty',
  'ikyavan ikyaavan ikyawan इक्यावन',
  'baavan bavan baawan बावन',
  'tirpan tirepan trepan तिरपन तिरेपन',
  'chauvan chauwan चौवन चउवन',
  'pachpan pachappan पचपन',
  'chhappan chappan छप्पन',
  'sattavan satavan sattawan सत्तावन',
  'atthavan athaavan athawan अट्ठावन अठावन',
  'unsath unasath unsaath उनसठ',
  'saath sath साठ sixty',
  'iksath ikasath iksaath इकसठ',
  'baasath basath baasaath बासठ',
  'tirsath tirepsath tirsaath तिरसठ',
  'chausath chaunsath chausaath चौंसठ चौसठ',
  'painsath painsaath paisath पैंसठ',
  'chhiyasath chhiyasaath chiyasath छियासठ',
  'sadsath sarsath सड़सठ सरसठ',
  'adsath arsath athsath अड़सठ',
  'unhattar unahattar उनहत्तर',
  'sattar सत्तर seventy',
  'ikhattar ikahattar इकहत्तर',
  'bahattar बहत्तर',
  'tihattar तिहत्तर',
  'chauhattar चौहत्तर',
  'pachhattar pachattar पचहत्तर',
  'chhihattar chihattar छिहत्तर',
  'satattar sathattar सतहत्तर',
  'athattar athhattar अठहत्तर',
  'unyasi unasi unnasi उन्यासी',
  'assi asi अस्सी eighty',
  'ikyasi ikyaasi इक्यासी',
  'bayasi byaasi बयासी',
  'tirasi tirasee तिरासी',
  'chaurasi chaurasee चौरासी',
  'pachasi pachaasi पचासी',
  'chhiyasi chiyasi छियासी',
  'sattasi satasi सत्तासी',
  'atthasi athasi अट्ठासी अठासी',
  'navasi nawasi navaasi नवासी',
  'nabbe nabbay नब्बे ninety',
  'ikyanve ikyaanave ikanave इक्यानवे',
  'bayanve bayaanave बानवे',
  'tiranve tiranave तिरानवे',
  'chauranve chauranave चौरानवे',
  'pachanve pachaanave पचानवे',
  'chhiyanve chiyaanve छियानवे',
  'sattanve sataanave सत्तानवे',
  'atthanve athaanave अट्ठानवे अठानवे',
  'ninyanve ninaanave ninnanve निन्यानवे',
];

const MULTS: Array<[number, string]> = [
  [100, 'sau सौ hundred'],
  [1000, 'hazaar hazar hajar hajaar हज़ार हजार thousand'],
  [100000, 'lakh lakhs lac laakh लाख'],
  [10000000, 'crore karod करोड़ करोड'],
];

const MODS: Array<[Mod, string]> = [
  ['dedh', 'dedh डेढ़ डेढ'],
  ['dhai', 'dhai dhaai ढाई'],
  ['sawa', 'sawa sava सवा'],
  ['paune', 'paune pone पौने'],
  ['saadhe', 'saadhe sadhe साढ़े साढे'],
];

type Mod = 'dedh' | 'dhai' | 'sawa' | 'paune' | 'saadhe';

/** Words that are also ordinary words: only trusted next to a currency word or multiplier. */
const AMBIGUOUS = 'do दो ek एक one two sath saath साठ साथ';
const ENGLISH_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety';

interface WordEntry {
  value: number;
  ambiguous: boolean;
  tens: boolean;
}

const WORDS = new Map<string, WordEntry>();
const MULT_MAP = new Map<string, number>();
const MOD_MAP = new Map<string, Mod>();
/** Folded keys that map to two different values: must stay empty (checked in tests). */
export const NUMBER_COLLISIONS: string[] = [];

(function build() {
  const amb = new Set<string>();
  for (const w of normalizeText(AMBIGUOUS).split(' ')) amb.add(foldToken(w));
  const tens = new Set<string>();
  for (const w of normalizeText(ENGLISH_TENS).split(' ')) tens.add(foldToken(w));
  ONES.forEach((list, value) => {
    for (const w of normalizeText(list).split(' ')) {
      if (!w) continue;
      const k = foldToken(w);
      const prev = WORDS.get(k);
      if (prev && prev.value !== value) NUMBER_COLLISIONS.push(`${k}:${prev.value}/${value}`);
      WORDS.set(k, { value, ambiguous: amb.has(k), tens: tens.has(k) && value >= 20 });
    }
  });
  for (const [v, list] of MULTS) {
    for (const w of normalizeText(list).split(' ')) if (w) MULT_MAP.set(foldToken(w), v);
  }
  for (const [m, list] of MODS) {
    for (const w of normalizeText(list).split(' ')) if (w) MOD_MAP.set(foldToken(w), m);
  }
})();

type Cls =
  | { t: 'digit'; v: number }
  | { t: 'word'; v: number; amb: boolean; tens: boolean }
  | { t: 'mult'; v: number }
  | { t: 'mod'; m: Mod }
  | { t: 'and' };

const DIGITS = /^\d+(\.\d+)?$/;

function classify(tok: string): Cls | null {
  if (DIGITS.test(tok)) return { t: 'digit', v: parseFloat(tok) };
  if (!tok || tok === '₹') return null;
  const f = foldToken(tok);
  if (!f) return null;
  if (f === 'and' || f === 'aur') return { t: 'and' };
  const m = MULT_MAP.get(f);
  if (m !== undefined) return { t: 'mult', v: m };
  const mod = MOD_MAP.get(f);
  if (mod) return { t: 'mod', m: mod };
  const w = WORDS.get(f);
  if (w) return { t: 'word', v: w.value, amb: w.ambiguous, tens: w.tens };
  return null;
}

export interface NumberRun {
  /** token index range [start, end) */
  start: number;
  end: number;
  value: number;
  hasMult: boolean;
  hasDigit: boolean;
  /** true when every numeric word in the run is one of the ambiguous words (do, ek, ...) */
  onlyAmbiguous: boolean;
}

function evaluate(cls: Cls[]): { value: number; hasMult: boolean } | null {
  let total = 0;
  let cur = 0;
  let mod: Mod | null = null;
  let hasMult = false;
  const applyMod = (n: number, m: Mod): number =>
    m === 'sawa' ? n + 0.25 : m === 'paune' ? n - 0.25 : m === 'saadhe' ? n + 0.5 : n;
  for (const c of cls) {
    if (c.t === 'and') continue;
    if (c.t === 'mod') {
      if (c.m === 'dedh') cur += 1.5;
      else if (c.m === 'dhai') cur += 2.5;
      else mod = c.m;
      continue;
    }
    if (c.t === 'digit' || c.t === 'word') {
      let n = c.v;
      if (mod) {
        n = applyMod(n, mod);
        mod = null;
      }
      cur += n;
      continue;
    }
    // multiplier
    hasMult = true;
    let base = cur;
    if (mod) {
      base = applyMod(base === 0 ? 1 : base, mod);
      mod = null;
    } else if (base === 0) base = 1;
    if (c.v >= 1000) {
      total += base * c.v;
      cur = 0;
    } else {
      cur = base * c.v;
    }
  }
  if (mod) return null; // dangling "sawa"
  const value = Math.round((total + cur) * 100) / 100;
  if (!isFinite(value) || value <= 0) return null;
  return { value, hasMult };
}

/** Find every maximal numeric phrase in a token list. */
export function findNumberRuns(tokens: string[]): NumberRun[] {
  const runs: NumberRun[] = [];
  let i = 0;
  while (i < tokens.length) {
    const first = classify(tokens[i]);
    if (!first || first.t === 'and') {
      i++;
      continue;
    }
    const start = i;
    const cls: Cls[] = [];
    let prev: Cls | null = null;
    let j = i;
    while (j < tokens.length) {
      const c = classify(tokens[j]);
      if (!c) break;
      if (c.t === 'and') {
        // English "one hundred and fifty": only between a multiplier and a number
        const nxt = j + 1 < tokens.length ? classify(tokens[j + 1]) : null;
        if (prev && prev.t === 'mult' && nxt && (nxt.t === 'word' || nxt.t === 'digit')) {
          cls.push(c);
          j++;
          continue;
        }
        break;
      }
      const isNum = c.t === 'digit' || c.t === 'word';
      const prevIsNum = prev !== null && (prev.t === 'digit' || prev.t === 'word');
      if (isNum && prevIsNum) {
        // numbers cannot touch, except English "twenty five"
        const ok = prev!.t === 'word' && prev!.tens && c.t === 'word' && c.v >= 1 && c.v <= 9;
        if (!ok) break;
      }
      if (c.t === 'mult' && prev && prev.t === 'mult') break;
      if (c.t === 'mod' && prev && (prev.t === 'digit' || prev.t === 'word' || prev.t === 'mult')) break;
      cls.push(c);
      prev = c;
      j++;
    }
    // drop a trailing modifier that never found its number
    while (cls.length && (cls[cls.length - 1].t === 'mod' || cls[cls.length - 1].t === 'and')) {
      const last = cls[cls.length - 1];
      if (last.t === 'mod' && (last.m === 'dedh' || last.m === 'dhai')) break;
      cls.pop();
      j--;
    }
    const ev = cls.length ? evaluate(cls) : null;
    if (ev) {
      const words = cls.filter(c => c.t === 'word') as Array<Extract<Cls, { t: 'word' }>>;
      runs.push({
        start,
        end: start + cls.length,
        value: ev.value,
        hasMult: ev.hasMult,
        hasDigit: cls.some(c => c.t === 'digit'),
        onlyAmbiguous: words.length > 0 && words.every(w => w.amb) && !cls.some(c => c.t === 'digit'),
      });
    }
    i = Math.max(j, start + 1);
  }
  return runs;
}

/** Parse a string that is *entirely* a number phrase ("teen sau pachas", "₹ 240"). */
export function parseNumberPhrase(text: string): number | null {
  const tokens = normalizeText(text)
    .split(' ')
    .filter(t => t && t !== '₹');
  if (!tokens.length) return null;
  const runs = findNumberRuns(tokens);
  if (runs.length !== 1) return null;
  const r = runs[0];
  if (r.start !== 0 || r.end !== tokens.length) return null;
  return r.value;
}

/** Spoken words for tests / docs. */
export function numberWordFor(value: number, script: 'latin' | 'devanagari' = 'latin'): string {
  const list = ONES[value];
  if (list === undefined) throw new Error('0..99 only');
  const words = list.split(' ');
  const pick = script === 'latin' ? words.find(w => /^[a-z]+$/.test(w)) : words.find(w => /[ऀ-ॿ]/.test(w));
  return pick ?? words[0];
}
