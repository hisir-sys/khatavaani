/**
 * Rules-first intent parser for Hindi / English / Hinglish shop-counter sentences.
 * No network, no API key. Returns the intent, the amount, the item words and a ranked
 * list of possible customer-name spans; the dialog layer resolves the name against
 * the saved customers and decides what to ask.
 *
 * Safety principle: when unsure, return null / a missing amount, never a guess.
 */
import { findNumberRuns, type NumberRun } from './numbers';
import { foldSet, foldToken, normalizeText, titleCase } from './text';
import {
  ALL_VOCAB, BALANCE, CREDIT_STRONG, CREDIT_WEAK, CURRENCY, DUES_ALL, DUES_PEOPLE, DUES_STRONG, FILLER, GAVE, GIVE_WORDS, HONORIFICS,
  MESSAGE, PAY_STRONG, POST_MEDIUM, POST_PAR, POST_STRONG, PREP_EN, QUERY, REMIND, SEND, TOOK_VERB, UNDO_STRONG, UNDO_TARGET,
  UNDO_VERB, UNDO_WEAK, UNITS, WENT,
} from './lexicon';

export type Intent = 'CREDIT' | 'PAYMENT' | 'BALANCE' | 'DUES' | 'UNDO' | 'REMIND';

export interface Candidate {
  /** original-script tokens of the possible name, in spoken order */
  tokens: string[];
  idx: number[];
  strength: 'strong' | 'medium' | 'weak';
  /** the name to use if this turns out to be a new customer */
  creationName: string;
}

export interface ParsedCommand {
  intent: Intent;
  amountPaise: number | null;
  tokens: string[];
  candidates: Candidate[];
  /** token indices of the number phrase chosen as the amount */
  amountIdx: number[];
  /** the sentence asked something ("kitna", "how much", "?") */
  query: boolean;
  /** "total", "sab", "poora": a balance question without a name means everyone */
  wantsAll: boolean;
  source: 'rules' | 'llm';
  /** items spoken by an LLM parse (rules compute them with makeItems) */
  llmItems?: string;
}

const EN_VERBS = foldSet('paid pays owes owe owed gave took bought borrowed received deposited');
const CONNECTORS = foldSet('aur and और');
const MAX_RUPEES = 10_000_000;

/** Pick the number phrase that is the amount, or null when it is missing or unclear. */
function chooseAmount(tokens: string[], folds: string[], runs: NumberRun[]): { run: NumberRun | null; ambiguous: boolean } {
  const isCur = (i: number) => i >= 0 && i < tokens.length && (tokens[i] === '₹' || CURRENCY.has(folds[i]));
  const isUnit = (i: number) => i >= 0 && i < tokens.length && UNITS.has(folds[i]);
  const adj: NumberRun[] = [];
  const plain: NumberRun[] = [];
  for (const r of runs) {
    if (isUnit(r.end)) continue; // "2 kilo atta" is a quantity, not money
    const bare = !r.hasDigit && !r.hasMult;
    if (isCur(r.start - 1) || isCur(r.end)) adj.push(r);
    else if (!bare) plain.push(r);
  }
  if (adj.length) return { run: adj[0], ambiguous: false };
  if (plain.length === 1) return { run: plain[0], ambiguous: false };
  if (plain.length > 1) {
    const same = plain.every(r => r.value === plain[0].value);
    return same ? { run: plain[0], ambiguous: false } : { run: null, ambiguous: true };
  }
  return { run: null, ambiguous: false };
}

export function parseCommand(raw: string): ParsedCommand | null {
  const norm = normalizeText(raw);
  if (!norm) return null;
  const tokens = norm.split(' ').filter(Boolean);
  const folds = tokens.map(t => (t === '₹' ? '₹' : foldToken(t)));
  const n = tokens.length;
  const any = (set: Set<string>) => folds.some(f => set.has(f));
  const hasWord = (w: string) => folds.includes(foldToken(w));

  // ---- amount ---------------------------------------------------------------------
  const runs = findNumberRuns(tokens);
  const { run: amountRun } = chooseAmount(tokens, folds, runs);
  let amountPaise: number | null = null;
  let amountIdx: number[] = [];
  if (amountRun && amountRun.value > 0 && amountRun.value <= MAX_RUPEES) {
    amountPaise = Math.round(amountRun.value * 100);
    for (let i = amountRun.start; i < amountRun.end; i++) amountIdx.push(i);
  }
  const hasAmount = amountPaise !== null;

  // ---- intent ---------------------------------------------------------------------
  const undoWeakGive = folds.some((f, i) => UNDO_WEAK.has(f) && i + 1 < n && GIVE_WORDS.has(folds[i + 1]));
  const undo = any(UNDO_STRONG) || undoWeakGive || (any(UNDO_VERB) && any(UNDO_TARGET));
  const remind = any(REMIND) || (any(MESSAGE) && any(SEND));
  const dues = any(DUES_STRONG) || (any(DUES_PEOPLE) && (any(BALANCE) || any(QUERY) || any(CREDIT_STRONG)));
  const query = any(QUERY) || raw.includes('?') || raw.includes('？');

  const tookAndWent = folds.some((f, i) => TOOK_VERB.has(f) && i + 1 < n && WENT.has(folds[i + 1]));
  const baakiWord = hasWord('baaki') || hasWord('बाकी');
  const payStrong = any(PAY_STRONG);
  let creditStrong = any(CREDIT_STRONG) || tookAndWent || (baakiWord && hasAmount && !query && !payStrong);
  const creditWeak = any(CREDIT_WEAK);
  const gave = any(GAVE);
  const hasNe = hasWord('ne');
  const hasSe = hasWord('se');
  const hasKo = hasWord('ko');
  if (payStrong && hasNe && any(CREDIT_STRONG) && !tookAndWent) creditStrong = false; // "ne udhaar chuka diya" = he settled his udhaar

  let direction: 'CREDIT' | 'PAYMENT' | null = null;
  if (payStrong && !creditStrong) direction = 'PAYMENT';
  else if (creditStrong && !payStrong) direction = 'CREDIT';
  else if (creditStrong && payStrong) direction = hasNe || hasSe ? 'PAYMENT' : 'CREDIT';
  else if (gave) direction = hasNe || hasSe ? 'PAYMENT' : hasKo ? 'CREDIT' : 'PAYMENT';
  else if (creditWeak) direction = 'CREDIT';

  let intent: Intent | null = null;
  if (undo) intent = 'UNDO';
  else if (remind) intent = 'REMIND';
  else if (dues) intent = 'DUES';
  else if (hasAmount && direction && !(query && direction === 'CREDIT' && !creditWeak && !gave)) intent = direction;
  else if ((query && (any(BALANCE) || creditStrong || payStrong || gave)) || (!hasAmount && any(BALANCE) && !payStrong && !gave)) intent = 'BALANCE';
  else if (direction) intent = direction; // entry with a missing amount: the dialog will ask
  if (!intent) return null;

  // ---- name candidates --------------------------------------------------------------
  const numeric = new Set<number>();
  for (const r of runs) {
    const isCur = (i: number) => i >= 0 && i < n && (tokens[i] === '₹' || CURRENCY.has(folds[i]));
    const keep = r.hasDigit || r.hasMult || isCur(r.start - 1) || isCur(r.end) || (r.end < n && UNITS.has(folds[r.end]));
    if (keep) for (let i = r.start; i < r.end; i++) numeric.add(i);
  }
  const isVocab = (i: number) => ALL_VOCAB.has(folds[i]) || numeric.has(i) || folds[i] === '' || folds[i] === '₹';
  const nameOk = (i: number) => !isVocab(i) && !HONORIFICS.has(folds[i]);
  const seen = new Set<string>();
  const out: Candidate[] = [];
  const add = (idx: number[], strength: Candidate['strength']) => {
    if (!idx.length) return;
    const key = idx.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    const toks = idx.map(i => tokens[i]);
    const creation = idx.length === 2 && idx[0] === 0 ? toks.join(' ') : toks[toks.length - 1];
    out.push({ tokens: toks, idx, strength, creationName: titleCase(creation) });
  };
  const left = (p: number): number[] => {
    let i = p - 1;
    while (i >= 0 && HONORIFICS.has(folds[i])) i--;
    const idx: number[] = [];
    while (i >= 0 && idx.length < 2 && nameOk(i)) {
      idx.unshift(i);
      i--;
    }
    return idx;
  };
  const right = (p: number): number[] => {
    const idx: number[] = [];
    let i = p + 1;
    while (i < n && idx.length < 2 && nameOk(i)) {
      idx.push(i);
      i++;
    }
    return idx;
  };
  for (let p = 0; p < n; p++) {
    const f = folds[p];
    if (POST_STRONG.has(f)) add(left(p), 'strong');
    else if (EN_VERBS.has(f)) add(left(p), 'strong');
    else if (PREP_EN.has(f)) add(right(p), 'strong');
  }
  for (let p = 0; p < n; p++) {
    const f = folds[p];
    if (POST_MEDIUM.has(f) || POST_PAR.has(f)) add(left(p), 'medium');
  }
  // weak: any leftover run of unknown words, usable only to match an existing customer
  for (let i = 0; i < n; ) {
    if (!nameOk(i)) {
      i++;
      continue;
    }
    const idx: number[] = [];
    while (i < n && nameOk(i) && idx.length < 3) idx.push(i++);
    add(idx, 'weak');
  }

  return {
    intent,
    amountPaise,
    tokens,
    candidates: out,
    amountIdx,
    query,
    wantsAll: any(DUES_ALL),
    source: 'rules',
  };
}

/**
 * The goods mentioned in a credit sentence: unknown words, plus quantities like "2 kilo".
 * Words used as the customer's name are excluded by the caller via excludeIdx.
 */
export function makeItems(parsed: ParsedCommand, excludeIdx: number[] = []): string {
  if (parsed.llmItems !== undefined) return parsed.llmItems;
  const { tokens } = parsed;
  const folds = tokens.map(t => (t === '₹' ? '₹' : foldToken(t)));
  const n = tokens.length;
  const skip = new Set<number>([...excludeIdx, ...parsed.amountIdx]);
  const runs = findNumberRuns(tokens);
  const qty = new Set<number>();
  for (const r of runs) {
    if (r.end < n && UNITS.has(folds[r.end]) && !skip.has(r.start)) {
      for (let i = r.start; i <= r.end; i++) qty.add(i);
    }
  }
  const parts: string[] = [];
  let sep = false;
  for (let i = 0; i < n; i++) {
    if (skip.has(i)) {
      sep = parts.length > 0 ? sep : false;
      continue;
    }
    const f = folds[i];
    if (CONNECTORS.has(f)) {
      if (parts.length) sep = true;
      continue;
    }
    const isItem = qty.has(i) || (!ALL_VOCAB.has(f) && f !== '' && !HONORIFICS.has(f) && !/^\d/.test(tokens[i]) && tokens[i] !== '₹');
    if (!isItem) continue;
    parts.push((sep ? ', ' : parts.length ? ' ' : '') + tokens[i]);
    sep = false;
  }
  void FILLER;
  return parts.join('').trim();
}
