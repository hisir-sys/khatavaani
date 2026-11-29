// Optional AI helper. It only runs when the user pastes their own key in Settings; nothing is bundled.
// The key stays in this browser. Without a key, none of this code makes a network call.
import type { Parsed } from "./parser";

export type Provider = "anthropic" | "openai" | "none";

export const providerFor = (key: string): Provider => {
  const k = key.trim();
  if (!k) return "none";
  return k.startsWith("sk-ant-") ? "anthropic" : "openai";
};

export const CANNOT = "CANNOT_ANSWER";

const ASK_SYSTEM =
  "You are KhataVaani, a friendly assistant inside a voice-first udhaar (credit) ledger app for Indian kirana shop owners. " +
  "Answer the question in the same language the user used (Hindi in Devanagari for Hindi, otherwise simple English or Hinglish). " +
  "Reply in at most three short plain sentences that sound natural when read aloud. No markdown, no lists, no emojis. " +
  "Use the shop data below only when the question is about the shop. " +
  `If you do not know the answer or cannot answer reliably, reply with exactly ${CANNOT}. ` +
  "You cannot change the ledger, so never claim to have saved, deleted or sent anything.";

const PARSE_SYSTEM =
  'Extract a kirana ledger command from any Indian language (Hindi, Bengali, Marathi, Gujarati, Tamil, Telugu, Kannada, Malayalam, Punjabi, Urdu, Odia, Assamese) or English/Hinglish, in native script or Latin letters. Write the customer name in Latin letters. Reply JSON only: {"intent":"CREDIT|PAYMENT|BALANCE|DUES|UNDO|REMIND|NONE","name":"","amount":0,"items":""}. amount is rupees as a number.';

async function call(key: string, system: string, user: string, json: boolean, maxTokens: number): Promise<string | null> {
  const provider = providerFor(key);
  if (provider === "none") return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    if (provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: ctl.signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
      });
      if (!res.ok) return null;
      const j = await res.json();
      return (j.content?.[0]?.text as string | undefined) ?? null;
    }
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: json ? 0 : 0.3,
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {}),
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    if (!res.ok) return null;
    return ((await res.json()).choices?.[0]?.message?.content as string | undefined) ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** General question. Returns null when no key, a network error, or the model says it cannot answer. */
export async function askAI(question: string, snapshot: string, key: string): Promise<string | null> {
  const out = await call(key, `${ASK_SYSTEM}\n\nShop data: ${snapshot}`, question, false, 300);
  if (!out) return null;
  const text = out.trim();
  if (!text || text.includes(CANNOT)) return null;
  return text.replace(/[*_`#]/g, "");
}

/** Command extraction fallback. Always confirmed with the owner before saving anything. */
export async function parseWithAI(raw: string, key: string): Promise<Parsed | null> {
  const out = await call(key, PARSE_SYSTEM, raw, true, 120);
  if (!out) return null;
  try {
    const j = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    if (!["CREDIT", "PAYMENT", "BALANCE", "DUES", "UNDO", "REMIND"].includes(j.intent)) return null;
    return { intent: j.intent, amount: Math.round(Number(j.amount) || 0), items: String(j.items ?? ""), name: String(j.name ?? ""), tokens: [] };
  } catch {
    return null;
  }
}
