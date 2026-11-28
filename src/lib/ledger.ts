// Append-only, hash-chained ledger. Balances are ALWAYS derived from events.
// Tamper-evident (edits/deletions are detectable), not tamper-proof.
import { sha256 } from "./sha256";

export type EventType = "CREDIT" | "PAYMENT" | "REVERSAL";

export interface LedgerEvent {
  id: string;
  name: string;
  type: EventType;
  /** paise: + increases what the customer owes, - decreases */
  delta: number;
  items: string;
  transcript: string;
  ts: number;
  /** sha256 of the voice clip bytes ("" if none) */
  clipHash: string;
  /** id of the event this one reverses ("" if none) */
  reverses: string;
  prevHash: string;
  hash: string;
}

export interface Customer {
  name: string;
  phone?: string;
}

export interface Checkpoint {
  count: number;
  hash: string;
}

export interface LedgerData {
  customers: Customer[];
  events: LedgerEvent[];
  checkpoint?: Checkpoint;
}

export interface EventInput {
  name: string;
  type: EventType;
  delta: number;
  items?: string;
  transcript?: string;
  clipHash?: string;
  reverses?: string;
  ts?: number;
}

export const GENESIS = "GENESIS";

export const eventBody = (e: Omit<LedgerEvent, "hash" | "prevHash">) =>
  JSON.stringify([e.id, e.name, e.type, e.delta, e.items, e.transcript, e.ts, e.clipHash, e.reverses]);

export const hashEvent = (prevHash: string, e: Omit<LedgerEvent, "hash" | "prevHash">) =>
  sha256(prevHash + eventBody(e));

const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Build the next event in the chain. The hash covers the previous hash and the voice-clip hash. */
export async function makeEvent(prev: LedgerEvent | undefined, input: EventInput): Promise<LedgerEvent> {
  const base = {
    id: rid(),
    name: input.name,
    type: input.type,
    delta: input.delta,
    items: input.items ?? "",
    transcript: input.transcript ?? "",
    ts: input.ts ?? Date.now(),
    clipHash: input.clipHash ?? "",
    reverses: input.reverses ?? "",
  };
  const prevHash = prev ? prev.hash : GENESIS;
  return { ...base, prevHash, hash: await hashEvent(prevHash, base) };
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Customer balance in rupees (derived). Positive = customer owes the shop. */
export function balanceOf(events: LedgerEvent[], name: string): number {
  return events.filter((e) => sameName(e.name, name)).reduce((s, e) => s + e.delta, 0) / 100;
}

export function duesList(data: LedgerData): { name: string; balance: number }[] {
  const names = new Set<string>([...data.customers.map((c) => c.name), ...data.events.map((e) => e.name)]);
  return [...names]
    .map((name) => ({ name, balance: balanceOf(data.events, name) }))
    .filter((x) => x.balance > 0)
    .sort((a, b) => b.balance - a.balance);
}

/** The last event that has not been reversed and is not itself a reversal. */
export function undoTarget(events: LedgerEvent[]): LedgerEvent | undefined {
  const done = new Set(events.filter((e) => e.reverses).map((e) => e.reverses));
  return [...events].reverse().find((e) => e.type !== "REVERSAL" && !done.has(e.id));
}

export interface VerifyResult {
  ok: boolean;
  total: number;
  /** index of the first broken event, or -1 */
  brokenIndex: number;
  reason: "" | "link" | "hash" | "clip" | "truncated";
  clipsChecked: number;
  clipsMissing: number;
  clipsBad: string[];
  message: string;
}

export interface VerifyOptions {
  checkpoint?: Checkpoint;
  /** returns sha256 of the stored clip for an event id, or null if the clip is not on this device */
  clipHashOf?: (id: string) => Promise<string | null>;
}

export async function verifyChain(events: LedgerEvent[], opts: VerifyOptions = {}): Promise<VerifyResult> {
  const res: VerifyResult = {
    ok: true, total: events.length, brokenIndex: -1, reason: "", clipsChecked: 0, clipsMissing: 0, clipsBad: [], message: "",
  };
  let prev = GENESIS;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.prevHash !== prev) {
      res.ok = false; res.brokenIndex = i; res.reason = "link";
      res.message = `Entry #${i + 1} is not linked to the one before it (an entry was removed, inserted or reordered).`;
      return res;
    }
    if ((await hashEvent(prev, e)) !== e.hash) {
      res.ok = false; res.brokenIndex = i; res.reason = "hash";
      res.message = `Entry #${i + 1} was changed after it was saved.`;
      return res;
    }
    if (e.clipHash && opts.clipHashOf) {
      const h = await opts.clipHashOf(e.id);
      if (h === null) res.clipsMissing++;
      else {
        res.clipsChecked++;
        if (h !== e.clipHash) res.clipsBad.push(e.id);
      }
    }
    prev = e.hash;
  }
  if (res.clipsBad.length) {
    res.ok = false;
    res.reason = "clip";
    res.brokenIndex = events.findIndex((e) => e.id === res.clipsBad[0]);
    res.message = `${res.clipsBad.length} voice clip(s) do not match their saved fingerprint.`;
    return res;
  }
  const cp = opts.checkpoint;
  if (cp && (events.length < cp.count || (cp.count > 0 && events[cp.count - 1]?.hash !== cp.hash))) {
    res.ok = false;
    res.reason = "truncated";
    res.message = "Entries were removed from the end of the record (checkpoint on this device no longer matches).";
    return res;
  }
  res.message = events.length
    ? `All ${events.length} entries are intact and correctly chained.`
    : "No entries yet. Nothing to verify.";
  return res;
}
