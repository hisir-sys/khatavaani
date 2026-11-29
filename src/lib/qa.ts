// Offline question answering about the shop's own khata, plus help, greetings, small calculator and clock.
// Runs before the command parser, but only fires on specific patterns. Anything else returns null so the
// caller can try the command parser, an optional AI model, and finally say "I cannot answer that".
import type { Ctx, Reply } from "./assistant";
import { buildInsights, explain, flow, startOfDay, DAY, debtorStats } from "./insights";
import { rupees } from "./format";
import { canonDev, nkey } from "./text";

const R = (src: string) => new RegExp(canonDev(src));
const T = (c: Ctx, hi: string, en: string) => (c.lang === "hi-IN" ? hi : en);
const WRITE_VERBS = R("udhaar|udhar|उधार|likh|लिख|jama|जमा|\\bdiye\\b|\\bdiya\\b|दिए|दिया|\\bmile\\b|मिले|chuka|चुका|yaad dila|याद दिला|hatao|हटाओ|galat|गलत");

const HELP = R(
  "\\bhelp\\b|madad|मदद|samajh nahi|samjh nahi|samjha nahi|samajh nhi|समझ नहीं|समझ नही|समझा नहीं|not able to understand|(do not|dont|don't|cant|can't|cannot) (understand|follow)|confus|" +
    "kaise (use|chala|bol|likh|kar)|कैसे (चला|बोल|लिख|कर|इस्तेमाल)|how (do|to|can) i (use|speak|say|write|add|start)|how does this work|what can you do|kya kar sakte|क्या कर सकते|kya bolu|क्या बोलूँ|क्या बोलूं|" +
    "(i am|i'm|main) (stuck|lost)|\\bguide\\b|\\btutorial\\b|samjhao|समझाओ|batao kaise|बताओ कैसे|explain (this|the app)",
);
const GREET = R("^(hi|hello|hey|namaste|namaskar|नमस्ते|नमस्कार|हैलो|हेलो|ram ram|राम राम|good (morning|evening|afternoon))( .*)?$");
const THANKS = R("\\b(thanks|thank you|thankyou|shukriya|dhanyavad|dhanyavaad|badhiya|well done)\\b|शुक्रिया|धन्यवाद|बढ़िया|बढिया");
const WHO = R("who are you|what are you|what is khatavaani|what is bolo khata|tum kaun|aap kaun|tu kaun|तुम कौन|आप कौन|tumhara naam|aapka naam|तुम्हारा नाम|आपका नाम|your name");
const TIME = R("what('?s| is)? the time|what time|time kya|kitne baje|कितने बजे|समय क्या|\\bwaqt\\b|today('?s)? date|what('?s| is) the date|aaj (ki|kya) (tarikh|date)|आज की तारीख|tarikh kya|तारीख क्या|which day|aaj kaun sa din|आज कौन सा दिन");

const TOP = R("sabse (zyada|jyada|bada|badi|jyaada)|सबसे (ज़्यादा|ज्यादा|बड़ा|बड़ी)|\\b(most|biggest|largest|highest|top)\\b|zyada (udhaar|baaki)|ज्यादा (उधार|बाकी)");
const DUE_WORD = R("baaki|baki|bakaya|udhaar|udhar|owes?|owed|dues?|due|dena|बाकी|बकाया|उधार|देना");
const TOTAL = R("\\b(total|kul|sab mila|overall|altogether|in all)\\b|कुल|सब मिलाकर|टोटल");
const LATE = R(
  "paise nahi (de|diye)|nahi (de raha|diya|chuka)|not paid|hasn'?t paid|haven'?t paid|unpaid|overdue|\\blate\\b|purana|purane|old(est)?|kaafi din|bahut din|long time|lambe samay|kab se|since when|" +
    "पैसे नहीं (दे|दिए)|नहीं दे रहा|नहीं दिए|पुराना|पुराने|काफ़ी दिन|कई दिन|बहुत दिन|कब से|कब तक",
);
const REMIND_WHO = R("kisko yaad|kis ko yaad|who should i remind|whom to remind|किसको याद|किस को याद|remind (whom|who)");
const HEALTH = R(
  "kaisa chal|कैसा चल|how('?s| is| are)( my| the)? (business|shop|khata|things|dhandha)|dhandha|धंधा|statistic|stats?\\b|graph|chart|insight|summary|report|overview|analysis|" +
    "doing (well|good|bad)|achha ya bura|अच्छा या बुरा|good or bad|kaisa hai|कैसा है|sehat|सेहत|health|saaransh|सारांश|aankde|आंकड़े|आँकड़े",
);
const COUNT = R("kitne (log|customer|grahak|logon|logo)|कितने (लोग|ग्राहक|कस्टमर)|how many (people|customers|debtors|persons)|number of (customers|people)");
const WINDOW_TODAY = R("\\b(aaj|today|abhi tak)\\b|आज");
const WINDOW_WEEK = R("hafte|hafta|week|7 din|saat din|हफ़्ते|हफ्ते|सप्ताह|7 दिन|सात दिन");
const WINDOW_MONTH = R("mahine|mahina|month|30 din|tees din|महीने|महीना|30 दिन|तीस दिन");
const GIVEN = R("udhaar diya|udhar diya|diya udhaar|credit (given|diya)|lent|gave|given|bech|bika|sale|sales|becha|उधार दिया|दिया उधार|बेचा|बिक्री");
const GOT = R("wapas|vapas|mila|mile|aaya|aaye|collect|received|recovered|vasool|vasuli|got back|paid back|jama hua|वापस|मिला|मिले|आया|आए|वसूल|वसूली|जमा हुआ");
const TREND = R("badh|ghat|badha|ghata|increas|decreas|trend|up or down|upar|neeche|बढ़|बढ|घट|ऊपर|नीचे|compare|pichle hafte|pichhle|पिछले हफ़्ते|पिछले हफ्ते");
const WHEN_PAID = R("kab (diya|diye|paid)|when (did|has).*pa(y|id)|last paid|aakhri baar|आख़िरी बार|आखिरी बार|कब दिया|कब दिए");
const OPEN_INS = R("graph|chart|statistic|stats|insight|aankde|आंकड़े|आँकड़े|report|dashboard");

const NUM = "\\d+(?:\\.\\d+)?";
const CALC_WORDS: [RegExp, string][] = [
  [/\b(plus|jod|add)\b|जोड़|जोड/g, "+"],
  [/\b(minus|ghata|ghatao|subtract)\b|घटा/g, "-"],
  [/\b(times|into|guna|multiplied by|multiply)\b|गुणा/g, "*"],
  [/\b(divided by|bhag|divide)\b|भाग/g, "/"],
];

const rs = (n: number) => rupees(n);
const clock = (c: Ctx) => {
  const d = new Date();
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const date = d.toLocaleDateString(c.lang === "hi-IN" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return { time, date };
};

/** Find a saved customer mentioned in the sentence (exact phonetic match on a whole word). */
export function mentionedCustomer(t: string, c: Ctx): string | null {
  for (const tok of t.split(" ")) {
    const k = nkey(tok);
    if (k.length < 3) continue;
    const hit = c.port.data().customers.find((x) => nkey(x.name) === k || x.name.split(" ").some((p) => nkey(p) === k));
    if (hit) return hit.name;
  }
  return null;
}

function calc(t: string): number | null {
  if (WRITE_VERBS.test(t)) return null;
  let s = t.replace(/(\d),(?=\d{3}\b)/g, "$1");
  // "18 percent of 1000" / "18% of 1000" / "1000 ka 18 percent"
  let m = s.match(new RegExp(`(${NUM})\\s*(?:%|percent|prati?shat|प्रतिशत|फीसदी)\\s*(?:of|ka|ki|ke|का|की|के)\\s*(${NUM})`));
  if (m) return (parseFloat(m[1]) / 100) * parseFloat(m[2]);
  m = s.match(new RegExp(`(${NUM})\\s*(?:of|ka|ki|ke|का|की|के)\\s*(${NUM})\\s*(?:%|percent|prati?shat|प्रतिशत|फीसदी)`));
  if (m) return (parseFloat(m[2]) / 100) * parseFloat(m[1]);
  for (const [re, op] of CALC_WORDS) s = s.replace(re, ` ${op} `);
  s = s.replace(/\bx\b/g, " * ").replace(/×/g, " * ").replace(/÷/g, " / ");
  const body = s.match(new RegExp(`${NUM}(?:\\s*[+\\-*/]\\s*${NUM})+`));
  if (!body) return null;
  const expr = body[0];
  if (!/^[\d.\s+\-*/]+$/.test(expr)) return null;
  // tiny safe evaluator: * and / first, then + and -
  const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length < 3) return null;
  const nums: number[] = [parseFloat(tokens[0])];
  const ops: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const v = parseFloat(tokens[i + 1]);
    if (op === "*" || op === "/") {
      const a = nums.pop() as number;
      if (op === "/" && v === 0) return null;
      nums.push(op === "*" ? a * v : a / v);
    } else {
      ops.push(op);
      nums.push(v);
    }
  }
  let r = nums[0];
  ops.forEach((op, i) => (r = op === "+" ? r + nums[i + 1] : r - nums[i + 1]));
  return Number.isFinite(r) ? Math.round(r * 100) / 100 : null;
}

const SUGGEST_DEFAULT = ["Kiska kitna baaki hai?", "Is hafte kitna wapas aaya?", "Sabse zyada udhaar kiska hai?"];

export function helpReply(c: Ctx): Reply {
  const ex = ["Ramesh ko 240 rupaye ka atta aur tel udhaar likh do", "Ramesh ne 300 diye", "Ramesh ka hisaab batao", "Kiska kitna baaki hai?"];
  return {
    text: T(
      c,
      "कोई बात नहीं, मैं समझाता हूँ। ऊपर वाले नीले माइक को दबाकर बोलिए, जैसे दुकान पर किसी से बात करते हैं। मैं नाम, रकम और सामान खुद पहचान लूँगा और हर एंट्री के बाद नया हिसाब बताऊँगा। गलती हो जाए तो “गलत है, हटाओ” बोलिए। नीचे के वाक्य छूकर आज़माइए।",
      "No problem, here is the simple way. Tap the big mic and talk like you would to a helper at the counter. I pick out the name, the amount and the items, and tell you the new balance after every entry. If something is wrong, say “galat hai, hatao”. Tap any sentence below to try it.",
    ),
    tone: "info", intent: "HELP", source: "rules", suggestions: ex,
    actions: [{ label: T(c, "आँकड़े देखें", "See statistics"), route: "/insights" }],
  };
}

/** Returns an answer, or null when this is not something the offline engine understands. */
export function answerQuestion(t: string, raw: string, c: Ctx): Reply | null {
  if (!t) return null;
  const data = c.port.data();
  const tokens = t.split(" ");
  const named = mentionedCustomer(t, c);

  if (HELP.test(t)) return helpReply(c);

  if (GREET.test(t) && tokens.length <= 4) {
    return {
      text: T(c, "नमस्ते! बोलिए, किसका खाता लिखना है? या पूछिए: “किसका कितना बाकी है?”", "Hello! Tell me an entry to write, or ask something like “who owes me the most?”"),
      tone: "info", intent: "ANSWER", source: "rules", suggestions: SUGGEST_DEFAULT,
    };
  }
  if (WHO.test(t)) {
    return {
      text: T(
        c,
        "मैं KhataVaani हूँ, आपकी दुकान का बोलने वाला उधार खाता। आप बोलते हैं, मैं एंट्री लिखता हूँ, आवाज़ की रिकॉर्डिंग सुरक्षित रखता हूँ और हिसाब बताता हूँ।",
        "I am KhataVaani, a talking udhaar ledger for your shop. You speak, I write the entry, keep the voice clip safe, and tell you the balance.",
      ),
      tone: "info", intent: "ANSWER", source: "rules", suggestions: SUGGEST_DEFAULT,
    };
  }
  if (THANKS.test(t) && tokens.length <= 5 && !WRITE_VERBS.test(t)) {
    return { text: T(c, "आपका स्वागत है! 🙏", "You are welcome! 🙏"), tone: "info", intent: "ANSWER", source: "rules" };
  }
  if (TIME.test(t)) {
    const k = clock(c);
    return { text: T(c, `अभी ${k.time} बजे हैं। आज ${k.date} है।`, `It is ${k.time}. Today is ${k.date}.`), tone: "info", intent: "ANSWER", source: "rules" };
  }

  // small calculator: "240 + 300", "18 percent of 1000", "240 plus 300"
  const hasLedgerWords = WRITE_VERBS.test(t);
  const calcVal = !hasLedgerWords ? calc(t) : null;
  if (calcVal !== null) {
    const shown = calcVal.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    return { text: T(c, `जवाब: ${shown}`, `That comes to ${shown}.`), tone: "ok", intent: "ANSWER", source: "rules" };
  }

  // ---- questions about the ledger ---------------------------------------------------
  const ins = buildInsights(data);
  const stats = debtorStats(data);

  if (named && (TREND.test(t) || WHEN_PAID.test(t)) && !/\d/.test(t)) {
    const s = stats.find((x) => x.name === named);
    if (s) {
      const dir = s.change7 > 0 ? T(c, `पिछले हफ़्ते से ${rs(s.change7)} बढ़ा`, `up ${rs(s.change7)} since last week`)
        : s.change7 < 0 ? T(c, `पिछले हफ़्ते से ${rs(s.change7)} घटा`, `down ${rs(s.change7)} since last week`)
        : T(c, "पिछले हफ़्ते जितना ही", "same as last week");
      const paid = s.lastPaidDays === null ? T(c, "अभी तक कोई पेमेंट नहीं आया।", "No payment yet.")
        : s.lastPaidDays === 0 ? T(c, "आज ही पेमेंट आया।", "Paid today.")
        : T(c, `आख़िरी पेमेंट ${s.lastPaidDays} दिन पहले आया।`, `Last paid ${s.lastPaidDays} day${s.lastPaidDays === 1 ? "" : "s"} ago.`);
      return {
        text: T(c, `${named} का बाकी ${rs(s.balance)}, ${dir}। ${paid}`, `${named} owes ${rs(s.balance)}, ${dir}. ${paid}`),
        tone: "info", intent: "ANSWER", source: "rules", name: named, balance: s.balance,
      };
    }
  }

  if (REMIND_WHO.test(t) || (LATE.test(t) && !named && (DUE_WORD.test(t) || /paise|पैसे|pay|paid/.test(t)))) {
    const list = (ins.late.length ? ins.late : ins.top).slice(0, 5);
    if (!list.length) return { text: T(c, "किसी का बाकी नहीं है। सब ठीक है!", "Nobody owes anything. All good!"), tone: "ok", intent: "ANSWER", source: "rules" };
    const names = list.map((x) => `${x.name} (${rs(x.balance)}${x.lastPaidDays !== null ? T(c, `, ${x.lastPaidDays} दिन से नहीं दिया`, `, ${x.lastPaidDays}d since last payment`) : ""})`).join(", ");
    return {
      text: ins.late.length
        ? T(c, `इन लोगों ने 2 हफ़्ते से ज़्यादा से नहीं दिया: ${names}।`, `These people have not paid for over 2 weeks: ${names}.`)
        : T(c, `अभी कोई बहुत लेट नहीं है। सबसे ज़्यादा बाकी: ${names}।`, `Nobody is very late right now. Biggest dues: ${names}.`),
      tone: "info", intent: "ANSWER", source: "rules", rows: list.map((x) => ({ name: x.name, balance: x.balance })),
      suggestions: list.slice(0, 2).map((x) => `${x.name} ko yaad dila do`),
    };
  }

  if (!named && TOP.test(t) && (DUE_WORD.test(t) || /customer|grahak|log|ग्राहक/.test(t))) {
    const top = ins.top.slice(0, 3);
    if (!top.length) return { text: T(c, "किसी का बाकी नहीं है।", "Nobody owes anything."), tone: "ok", intent: "ANSWER", source: "rules" };
    return {
      text: T(c, `सबसे ज़्यादा बाकी ${top[0].name} का है, ${rs(top[0].balance)}।`, `${top[0].name} owes the most: ${rs(top[0].balance)}.`),
      tone: "info", intent: "ANSWER", source: "rules", rows: top.map((x) => ({ name: x.name, balance: x.balance })), name: top[0].name, balance: top[0].balance,
    };
  }

  if (!named && COUNT.test(t)) {
    return {
      text: T(c, `${ins.customersCount} ग्राहक हैं, इनमें ${ins.debtors} का बाकी है।`, `You have ${ins.customersCount} customers, and ${ins.debtors} of them owe money.`),
      tone: "info", intent: "ANSWER", source: "rules",
    };
  }

  const win = WINDOW_TODAY.test(t) ? "today" : WINDOW_WEEK.test(t) ? "week" : WINDOW_MONTH.test(t) ? "month" : null;
  const wantsGiven = GIVEN.test(t);
  const wantsGot = GOT.test(t);
  const askish = /\b(kitna|kitne|how much|how many|total|kul|batao|bata|show)\b|कितना|कितने|कुल|बताओ|बता/.test(t) || raw.includes("?");
  if (!named && win && (wantsGiven || wantsGot || DUE_WORD.test(t)) && askish) {
    const t0 = startOfDay(Date.now());
    const f = win === "today" ? flow(data.events, t0, t0 + DAY) : win === "week" ? ins.week : ins.month;
    const label = win === "today" ? T(c, "आज", "Today") : win === "week" ? T(c, "पिछले 7 दिन में", "In the last 7 days") : T(c, "पिछले 30 दिन में", "In the last 30 days");
    const bothHi = `उधार दिया ${rs(f.given)}, वापस मिला ${rs(f.got)}।`;
    const bothEn = `you gave ${rs(f.given)} on udhaar and received ${rs(f.got)}.`;
    const only = wantsGiven && !wantsGot ? T(c, `उधार दिया ${rs(f.given)}।`, `you gave ${rs(f.given)} on udhaar.`)
      : wantsGot && !wantsGiven ? T(c, `वापस मिला ${rs(f.got)}।`, `you received ${rs(f.got)}.`)
      : T(c, bothHi, bothEn);
    return { text: `${label} ${only}`, tone: "info", intent: "ANSWER", source: "rules", actions: [{ label: T(c, "आँकड़े देखें", "See statistics"), route: "/insights" }] };
  }

  if (!named && TOTAL.test(t) && DUE_WORD.test(t)) {
    return {
      text: ins.outstanding > 0
        ? T(c, `कुल बाकी ${rs(ins.outstanding)} है, ${ins.debtors} लोगों का।`, `Total due is ${rs(ins.outstanding)} from ${ins.debtors} ${ins.debtors === 1 ? "person" : "people"}.`)
        : T(c, "किसी का बाकी नहीं है।", "Nobody owes anything."),
      tone: "info", intent: "ANSWER", source: "rules", rows: ins.top.slice(0, 5).map((x) => ({ name: x.name, balance: x.balance })),
    };
  }

  if (!named && HEALTH.test(t) && !WRITE_VERBS.test(t)) {
    const ex = explain(ins);
    const first = ex.lines.slice(0, 3).map((l) => (c.lang === "hi-IN" ? l.hi : l.en)).join(" ");
    return {
      text: `${c.lang === "hi-IN" ? ex.title.hi : ex.title.en}. ${first}`,
      tone: ex.level === "care" ? "warn" : "info", intent: "ANSWER", source: "rules",
      actions: [{ label: T(c, "पूरे आँकड़े और ग्राफ़", "Open statistics & graphs"), route: "/insights" }],
    };
  }

  if (OPEN_INS.test(t) && tokens.length <= 6) {
    return { text: T(c, "आँकड़े और ग्राफ़ खोल रहा हूँ।", "Here are your statistics and graphs."), tone: "info", intent: "ANSWER", source: "rules", actions: [{ label: T(c, "खोलें", "Open"), route: "/insights" }] };
  }
  return null;
}
