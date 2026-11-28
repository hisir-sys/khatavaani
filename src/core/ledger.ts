/**
 * Append-only ledger with a SHA-256 hash chain.
 *
 *  - Balances are always DERIVED from events, never stored.
 *  - Undo never deletes: it appends a REVERSAL event.
 *  - Each event hash covers the previous hash plus every field, including the
 *    hashes of its voice clips. Editing, deleting or re-ordering any past entry
 *    breaks every hash after it. This is tamper-EVIDENT, not tamper-proof: someone
 *    with full access to the device could rebuild the whole chain, so the head hash
 *    can be exported / shared as an anchor.
 */
import { sha256Hex } from './hash';

export const GENESIS = 'GENESIS';

export type EventType = 'CREDIT' | 'PAYMENT' | 'REVERSAL';

export interface ClipRef {
  /** sha256 hex of the raw audio bytes */
  hash: string;
  mime: string;
  bytes: number;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  createdAt: number;
}

export interface LedgerEvent {
  id: string;
  seq: number;
  ts: number;
  type: EventType;
  customerId: string;
  /** name as spoken/typed at the time; stays valid even if the customer is renamed later */
  customerName: string;
  /** signed paise: CREDIT +, PAYMENT -, REVERSAL = -(reversed delta) */
  delta: number;
  items: string;
  source: 'voice' | 'typed';
  transcript: string;
  clips: ClipRef[];
  /** id of the event this one reverses, or '' */
  reverses: string;
  prevHash: string;
  hash: string;
}

export type EventDraft = Omit<LedgerEvent, 'seq' | 'prevHash' | 'hash'>;

/** Canonical, order-stable serialisation of everything the hash protects. */
export function eventBody(e: Omit<LedgerEvent, 'prevHash' | 'hash'>): string {
  return JSON.stringify([
    e.id, e.seq, e.ts, e.type, e.customerId, e.customerName, e.delta, e.items, e.source, e.transcript,
    e.clips.map(c => [c.hash, c.mime, c.bytes]), e.reverses,
  ]);
}

export const computeHash = (prevHash: string, body: string): string => sha256Hex(prevHash + '\n' + body);

export function buildEvent(events: readonly LedgerEvent[], draft: EventDraft): LedgerEvent {
  const prev = events.length ? events[events.length - 1] : null;
  const base = { ...draft, seq: events.length };
  const prevHash = prev ? prev.hash : GENESIS;
  return { ...base, prevHash, hash: computeHash(prevHash, eventBody(base)) };
}

export type ProblemKind = 'seq' | 'prev-link' | 'hash' | 'reversal-target' | 'reversal-amount' | 'amount';

export interface Problem {
  index: number;
  id: string;
  kind: ProblemKind;
}

export interface ChainReport {
  ok: boolean;
  count: number;
  headHash: string;
  firstTs: number | null;
  lastTs: number | null;
  problems: Problem[];
}

export function verifyChain(events: readonly LedgerEvent[]): ChainReport {
  const problems: Problem[] = [];
  let prev = GENESIS;
  const byId = new Map<string, LedgerEvent>();
  events.forEach((e, i) => {
    if (e.seq !== i) problems.push({ index: i, id: e.id, kind: 'seq' });
    if (e.prevHash !== prev) problems.push({ index: i, id: e.id, kind: 'prev-link' });
    if (e.hash !== computeHash(e.prevHash, eventBody(e))) problems.push({ index: i, id: e.id, kind: 'hash' });
    if (!Number.isInteger(e.delta)) problems.push({ index: i, id: e.id, kind: 'amount' });
    if (e.type === 'REVERSAL') {
      const target = byId.get(e.reverses);
      if (!target) problems.push({ index: i, id: e.id, kind: 'reversal-target' });
      else if (target.delta + e.delta !== 0) problems.push({ index: i, id: e.id, kind: 'reversal-amount' });
    }
    byId.set(e.id, e);
    prev = e.hash;
  });
  return {
    ok: problems.length === 0,
    count: events.length,
    headHash: events.length ? events[events.length - 1].hash : GENESIS,
    firstTs: events.length ? events[0].ts : null,
    lastTs: events.length ? events[events.length - 1].ts : null,
    problems,
  };
}

/** Balance per customer id, in paise. Positive = the customer owes the shop. */
export function balances(events: readonly LedgerEvent[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of events) m.set(e.customerId, (m.get(e.customerId) ?? 0) + e.delta);
  return m;
}

export const balanceOf = (events: readonly LedgerEvent[], customerId: string): number =>
  events.reduce((s, e) => (e.customerId === customerId ? s + e.delta : s), 0);

export function reversedIds(events: readonly LedgerEvent[]): Set<string> {
  const s = new Set<string>();
  for (const e of events) if (e.type === 'REVERSAL' && e.reverses) s.add(e.reverses);
  return s;
}

/** The most recent entry that is not itself a reversal and has not been reversed yet. */
export function lastReversible(events: readonly LedgerEvent[]): LedgerEvent | undefined {
  const done = reversedIds(events);
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type !== 'REVERSAL' && !done.has(e.id)) return e;
  }
  return undefined;
}

export const totalDue = (events: readonly LedgerEvent[]): number => {
  let t = 0;
  for (const v of balances(events).values()) if (v > 0) t += v;
  return t;
}
