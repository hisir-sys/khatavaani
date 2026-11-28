// Conversation engine: utterance -> parse -> safety checks -> ledger -> read-back.
// Safety rules: save nothing when unsure; ask "Ramesh ya Rakesh?" for close names;
// confirm new customers; require a spoken "haan" above ₹5,000.
import { balanceOf, duesList, undoTarget, type Customer, type EventInput, type LedgerData, type LedgerEvent } from "./ledger";
import { findAmount } from "./numbers";
import { nameFromFree, parseCommand, resolveName, type Intent, type Parsed } from "./parser";
import { NO, YES, nkey, norm } from "./text";
import { num, reminderText, waLink } from "./format";

export type Lang = "hi-IN" | "en-IN";
export const BIG_AMOUNT = 5000;

export interface ClipData {
  dataUrl: string;
  hash: string;
}

export interface Choice {
  label: string;
  test: (t: string) => boolean;
  run: () => Promise<Reply>;
  kind?: "primary" | "cancel";
}

export interface ReplyAction {
  label: string;
  href?: string;
  route?: string;
}

export interface Reply {
  text: string;
  spoken?: string;
  tone: "ok" | "ask" | "info" | "warn" | "error";
  intent?: Intent | "UNKNOWN";
  name?: string;
  amount?: number;
  balance?: number;
  rows?: { name: string; balance: number }[];
  choices?: Choice[];
  free?: (t: string) => Promise<Reply | null>;
  actions?: ReplyAction[];
  eventId?: string;
}

export interface Pending {
  choices?: Choice[];
  free?: (t: string) => Promise<Reply | null>;
}

export interface LedgerPort {
  data(): LedgerData;
  addEvent(input: EventInput, clip?: ClipData | null): Promise<LedgerEvent>;
  addCustomer(name: string): boolean;
}

export interface Ctx {
  lang: Lang;
  port: LedgerPort;
  llmKey?: string;
}

const T = (c: Ctx, hi: string, en: string) => (c.lang === "hi-IN" ? hi : en);

const EXAMPLE_HI = "समझ नहीं आया। ऐसे बोलिए: “रमेश को 240 रुपये उधार लिख दो”";
const EXAMPLE_EN = "I did not understand, so nothing was saved. Try: “Ramesh ko 240 rupaye udhaar likh do”";

const cancelled = (c: Ctx): Reply => ({ text: T(c, "ठीक है, रद्द किया। कुछ सेव नहीं हुआ।", "Okay, cancelled. Nothing was saved."), tone: "info" });

const yes = (c: Ctx, onYes: () => Promise<Reply>, label?: string): Choice => ({
  label: label ?? T(c, "हाँ", "Yes"), test: YES, run: onYes, kind: "primary",
});
const no = (c: Ctx): Choice => ({ label: T(c, "नहीं", "No"), test: NO, run: async () => cancelled(c), kind: "cancel" });

const customers = (c: Ctx): Customer[] => c.port.data().customers;

/** Main entry point. `pending` is whatever the previous reply was waiting for. */
export async function handleUtterance(raw: string, clip: ClipData | null, ctx: Ctx, pending: Pending | null): Promise<Reply> {
  const t = norm(raw);
  if (!t) return { text: T(ctx, "कुछ सुनाई नहीं दिया।", "I did not catch anything."), tone: "error", intent: "UNKNOWN" };

  if (pending) {
    if (pending.free) {
      const r = await pending.free(t);
      if (r) return r;
    }
    const hit = pending.choices?.find((c) => c.test(t));
    if (hit) return hit.run();
  }

  let p = parseCommand(t, customers(ctx));
  if (!p && ctx.llmKey) p = await llmParse(raw, ctx);
  if (!p) return { text: T(ctx, EXAMPLE_HI, EXAMPLE_EN), tone: "error", intent: "UNKNOWN" };
  return dispatch(p, raw, clip, ctx);
}

async function dispatch(p: Parsed, raw: string, clip: ClipData | null, ctx: Ctx): Promise<Reply> {
  if (p.intent === "DUES") return dues(ctx);
  if (p.intent === "UNDO") return undo(ctx);
  return withName(p, p.name, raw, clip, ctx);
}

function dues(ctx: Ctx): Reply {
  const d = duesList(ctx.port.data());
  if (!d.length) return { text: T(ctx, "किसी का बाकी नहीं है।", "Nobody owes anything."), tone: "ok", intent: "DUES", rows: [] };
  const total = d.reduce((s, x) => s + x.balance, 0);
  const top = d.slice(0, 5).map((x) => `${x.name} ${num(x.balance)}`).join(", ");
  return {
    text: T(ctx, `${d.length} लोगों का बाकी है, कुल ${num(total)} रुपये: ${top}`, `${d.length} customers owe ${num(total)} rupees in total: ${top}`),
    tone: "ok", intent: "DUES", rows: d,
  };
}

async function undo(ctx: Ctx): Promise<Reply> {
  const last = undoTarget(ctx.port.data().events);
  if (!last) return { text: T(ctx, "हटाने के लिए कोई एंट्री नहीं।", "Nothing to undo."), tone: "info", intent: "UNDO" };
  await ctx.port.addEvent({ name: last.name, type: "REVERSAL", delta: -last.delta, reverses: last.id, transcript: "undo" });
  const a = Math.abs(last.delta) / 100;
  return {
    text: T(ctx, `आख़िरी एंट्री (${last.name}, ${num(a)} रुपये) हटा दी गई। कुल बाकी ${num(balanceOf(ctx.port.data().events, last.name))} रुपये।`,
      `Last entry (${last.name}, ${num(a)} rupees) was reversed. Total due ${num(balanceOf(ctx.port.data().events, last.name))} rupees.`),
    tone: "ok", intent: "UNDO", name: last.name, balance: balanceOf(ctx.port.data().events, last.name),
  };
}

/** Resolve who the entry is for, asking when unsure. */
async function withName(p: Parsed, spoken: string, raw: string, clip: ClipData | null, ctx: Ctx): Promise<Reply> {
  const m = resolveName(spoken, customers(ctx));
  const go = (name: string) => act(p, name, raw, clip, ctx);
  const needsCustomer = p.intent === "CREDIT" || p.intent === "PAYMENT";

  if (m.kind === "exact") return go(m.name);

  if (m.kind === "close") {
    const opts = m.options;
    const choices: Choice[] = opts.map((n, i) => ({
      label: n,
      kind: "primary",
      test: (x) => nkey(x).includes(nkey(n)) || (i === 0 ? /\b(pehla|pahla|first|1)\b|पहला/ : i === 1 ? /\b(doosra|dusra|second|2)\b|दूसरा/ : /\b(teesra|third|3)\b|तीसरा/).test(x),
      run: () => go(n),
    }));
    if (needsCustomer && spoken && !opts.some((o) => nkey(o) === nkey(spoken))) {
      choices.push({
        label: T(ctx, `नया: ${spoken}`, `New: ${spoken}`),
        test: (x) => /\b(naya|new)\b|नया/.test(x),
        run: async () => { ctx.port.addCustomer(spoken); return go(spoken); },
      });
    }
    return {
      text: opts.join(T(ctx, " या ", " or ")) + "?", tone: "ask", intent: p.intent, choices,
      spoken: opts.join(T(ctx, " या ", " or ")) + "?",
    };
  }

  if (m.kind === "new") {
    if (!needsCustomer) {
      return { text: T(ctx, `${m.name} नाम का कोई ग्राहक नहीं मिला।`, `No customer named ${m.name} found.`), tone: "warn", intent: p.intent };
    }
    return {
      text: T(ctx, `नया ग्राहक ${m.name}? हाँ या नहीं?`, `New customer ${m.name}? Yes or no?`),
      tone: "ask", intent: p.intent, name: m.name,
      choices: [yes(ctx, async () => { ctx.port.addCustomer(m.name); return go(m.name); }, T(ctx, "हाँ, जोड़ें", "Yes, add")), no(ctx)],
    };
  }

  // no name heard: ask for it
  return {
    text: T(ctx, "किसका खाता? नाम बोलिए।", "Whose account? Say the name."), tone: "ask", intent: p.intent,
    free: async (t) => {
      if (parseCommand(t, customers(ctx))) return null; // a brand-new command, not an answer
      const n = nameFromFree(t);
      return n ? withName(p, n, raw, clip, ctx) : null;
    },
  };
}

async function act(p: Parsed, name: string, raw: string, clip: ClipData | null, ctx: Ctx, confirmed = false): Promise<Reply> {
  const ev = () => ctx.port.data().events;
  const bal = balanceOf(ev(), name);

  if (p.intent === "BALANCE") {
    return {
      text: bal > 0 ? T(ctx, `${name} का कुल बाकी ${num(bal)} रुपये है।`, `${name} owes ${num(bal)} rupees.`)
        : bal < 0 ? T(ctx, `${name} का ${num(bal)} रुपये एडवांस जमा है।`, `${name} has ${num(bal)} rupees in advance.`)
        : T(ctx, `${name} का कुछ बाकी नहीं है।`, `${name} owes nothing.`),
      tone: "ok", intent: "BALANCE", name, balance: bal,
    };
  }

  if (p.intent === "REMIND") {
    const phone = ctx.port.data().customers.find((c) => c.name === name)?.phone;
    if (bal <= 0) return { text: T(ctx, `${name} का कुछ बाकी नहीं है, याद दिलाने की ज़रूरत नहीं।`, `${name} owes nothing, no reminder needed.`), tone: "info", intent: "REMIND", name, balance: bal };
    return {
      text: phone
        ? T(ctx, `${name} के लिए ${num(bal)} रुपये का रिमाइंडर तैयार है।`, `Reminder for ${name} (${num(bal)} rupees) is ready.`)
        : T(ctx, `${name} का फ़ोन नंबर सेव नहीं है। WhatsApp खुलेगा, नंबर खुद चुनना होगा।`, `No phone saved for ${name}. WhatsApp will open and you pick the contact.`),
      tone: "ok", intent: "REMIND", name, balance: bal,
      actions: [
        { label: "WhatsApp", href: waLink(phone, reminderText(name, bal, ctx.lang)) },
        ...(phone ? [] : [{ label: T(ctx, "नंबर जोड़ें", "Add number"), route: `/customer?name=${encodeURIComponent(name)}` }]),
      ],
    };
  }

  if (!p.amount) {
    return {
      text: T(ctx, "कितने रुपये?", "How many rupees?"), tone: "ask", intent: p.intent, name,
      free: async (t) => {
        if (parseCommand(t, customers(ctx))) return null;
        const a = findAmount(t.split(" "));
        return a ? act({ ...p, amount: a }, name, raw, clip, ctx) : null;
      },
    };
  }

  if (p.amount > BIG_AMOUNT && !confirmed) {
    return {
      text: T(ctx, `${num(p.amount)} रुपये बड़ी रकम है। ${name} के खाते में सेव करूँ? “हाँ” बोलिए।`, `${num(p.amount)} rupees is a large amount. Save it for ${name}? Say “haan” / yes.`),
      tone: "warn", intent: p.intent, name, amount: p.amount,
      choices: [yes(ctx, () => act(p, name, raw, clip, ctx, true), T(ctx, "हाँ, सेव करें", "Yes, save")), no(ctx)],
    };
  }

  const sign = p.intent === "CREDIT" ? 1 : -1;
  const e = await ctx.port.addEvent(
    { name, type: p.intent as "CREDIT" | "PAYMENT", delta: sign * p.amount * 100, items: p.items, transcript: raw },
    clip,
  );
  const b = balanceOf(ev(), name);
  const tail = b < 0 ? T(ctx, `एडवांस ${num(b)} रुपये।`, `Advance ${num(b)} rupees.`) : T(ctx, `कुल बाकी ${num(b)} रुपये।`, `Total due ${num(b)} rupees.`);
  return {
    text: sign > 0
      ? T(ctx, `${name}, ${num(p.amount)} रुपये जोड़े गए। ${tail}`, `${name}, ${num(p.amount)} rupees added. ${tail}`)
      : T(ctx, `${name} से ${num(p.amount)} रुपये मिले। ${tail}`, `${name} paid ${num(p.amount)} rupees. ${tail}`),
    tone: "ok", intent: p.intent, name, amount: p.amount, balance: b, eventId: e.id,
  };
}

/** Optional LLM fallback. Only runs when the user pasted a key in Settings. Key is never stored in code. */
async function llmParse(raw: string, ctx: Ctx): Promise<Parsed | null> {
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.llmKey}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: 'Extract a kirana ledger command from Hindi/English/Hinglish. Reply JSON only: {"intent":"CREDIT|PAYMENT|BALANCE|DUES|UNDO|REMIND|NONE","name":"","amount":0,"items":""}. amount in rupees as a number.' },
          { role: "user", content: raw },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = JSON.parse((await res.json()).choices?.[0]?.message?.content ?? "{}");
    if (!["CREDIT", "PAYMENT", "BALANCE", "DUES", "UNDO", "REMIND"].includes(j.intent)) return null;
    return { intent: j.intent, amount: Math.round(Number(j.amount) || 0), items: String(j.items ?? ""), name: String(j.name ?? ""), tokens: [] };
  } catch {
    return null;
  }
}
