# KhataVaani · बोल दिया, लिख गया  (a.k.a. Bolo Khata)

A **voice-first credit ledger (udhaar khata) for Indian kirana shops.** The owner or any counter
staff member *speaks* in Hindi, English or Hinglish. The app saves the entry with the time and the
**voice clip**, reads the new balance back, and keeps everything in a **tamper-evident, hash-chained log**.

Built with Next.js (static export) for the Scaler × Wispr Flow **"India Runs on Voice"** hackathon, Round 2 (theme: Livelihoods & small business).

> **No API keys needed.** No `.env` file needed. Data never leaves the browser.

### Speech vocabulary (feat/voice-vocab)
`src/lib/lexicon.ts` maps the many ways a phone writes a ledger word onto the words the parser knows: udhaar / udhar / udhari / उधारी / debt / karz / loan, advance / एडवांस, payment / peyment / पेमेंट / भुगतान / gpay / phonepe / lautaya, "teen so" -> "teen sau", and more, in Hindi, English and Hinglish. A saved customer's name that is slightly mis-heard still resolves. When the sentence has an amount and a person but no clear verb, the app asks "Udhaar or payment?" instead of failing. A complete command is also no longer discarded just because the phone reports a low confidence score. Tests: `tests/lexicon.test.ts`.

## Run it

```bash
docker compose up
# then open http://localhost:3000
```

Without Docker: `npm ci && npm run dev` → http://localhost:3000. Tests: `npx vitest run`.

## The problem (and the ₹12,000 story)

A shop owner I interviewed lost about **₹12,000**. A new employee did not write down a credit sale, and the
customer later said he had already paid. Paper notebooks and typing apps fail at a busy counter, with floury hands and a queue.
**Speaking is the only input that fits.** The voice clip plus the hash-chained, append-only log is the proof.

## What it does

Say: **"Ramesh ko 240 rupaye ka atta aur tel udhaar likh do"** → the app saves it, keeps the clip, and says
*"Ramesh, 240 rupaye jode gaye. Kul baaki 780 rupaye."*

| Intent | Example |
|---|---|
| Credit | "Ramesh ko 240 rupaye ka atta aur tel udhaar likh do" · "रमेश को 240 रुपये उधार लिख दो" |
| Payment | "Ramesh ne 300 diye" · "Imran paid 200 rupees" · "Sunita ke 200 jama karo" |
| Balance | "Ramesh ka hisaab batao" · "What is Ramesh balance" |
| Dues | "Kiska kitna baaki hai?" · "Who owes me money" |
| Undo | "Galat hai, hatao" (adds a *reversal* event, nothing is deleted) |
| Reminder | "Imran ko yaad dila do" → WhatsApp message to the saved number |

**Safety behaviour (save nothing when unsure)**
- Low speech confidence or unrecognised speech: nothing is saved; the text is put in the typed box to fix.
- Close names: asks **"Ramesh ya Rakesh?"** before saving.
- New customer: asks for confirmation first.
- Amounts above **₹5,000** need a spoken "haan" (or a tap).

**Ask it anything about your khata** (works offline, no key): "Sabse zyada udhaar kiska hai?", "Is hafte kitna wapas aaya?",
"Kaun paise nahi de raha?", "How is my business doing?", "Ramesh ka udhaar badh raha hai?", "18 percent of 1500".
Say "mujhe samajh nahi aaya" / "help" and it explains step by step with tap-to-try examples. Questions it cannot answer get an honest
*"I cannot answer that"* (with *key not set*), and nothing is saved. For open-ended questions, paste your own Anthropic or OpenAI key in
Settings; AI-parsed entries are always confirmed before they are saved.

**Insights (graphs and plain-language statistics)**: amount due over 7/30/90 days, given vs got back, collection rate, who owes most,
late payers, and an "In simple words" card (green / yellow / red) that a child could follow: *"The udhaar pile grew by ₹920. More went out than came back."*

**Other features**
- Responsive Apple-style UI: floating glass tab bar on phones, sidebar and two-column dashboards on tablets and desktops; light and dark.
- Voice settings: pick the reply voice, speed, and test it. The app auto-picks the best Hindi / English voice on your device.
- Hindi number words 0–99 (Latin and Devanagari) plus *sau, hazaar, lakh, dedh, dhai, sawa, saade, paune*, and digits / Devanagari digits.
- Typed-entry form that appears after **two failed voice attempts**, or when the mic / network / browser can't do voice, with an **offline banner**.
- Customer screen: phone number, full history with clip playback, balance, WhatsApp reminder.
- Export / import **JSON backup** (optionally with voice clips) and a **Verify record** screen showing the hash-chain result.
- Installable **PWA** (manifest + service worker): ledger, history and clip playback work offline.
- First-run guide with three example sentences, and a **demo data** button.
- Optional LLM fallback that only runs if *you* paste a key in Settings (stored only in your browser; "Key not set" otherwise).

## Architecture

```
src/lib/
  sha256.ts      SHA-256: crypto.subtle when available, pure-JS fallback (plain-http origins)
  text.ts        normalisation, Devanagari→Latin, phonetic keys, edit distance
  numbers.ts     Hindi/Hinglish/English number words → amount
  parser.ts      rules-first intent + name parser, fuzzy name resolution
  ledger.ts      append-only events, hash chain (includes voice-clip hash), balances derived from events, verify
  assistant.ts   conversation engine: questions → parse → safety checks → ledger → read-back
  qa.ts          offline answers about the khata, help, greetings, calculator
  insights.ts    statistics and plain-language explanations (derived from events)
  llm.ts         optional AI (user-pasted key): general questions + parse fallback
  voice.ts       swappable STT interface (Web Speech API impl), clip recorder + level meter, TTS
  store.tsx      localStorage (ledger) + IndexedDB (clips), backup/restore
src/app/         Home · Insights · Khata (customers) · Customer · Settings · Verify
src/components/  GlassSurface, mic orb with live waveform, charts (SVG), conversation turns, nav
public/          manifest, service worker, icons
```

- **Events are append-only.** Each event's hash = SHA-256(previous hash + id, name, type, amount, items, transcript, time, **clip hash**, reverses).
- **Balances are never stored**, always summed from events. Undo = a reversal event.
- A checkpoint (count + last hash) on the device also reveals entries deleted from the *end*.
- **Design:** `GlassSurface` is a translucent layer with `backdrop-filter: blur(24px) saturate(180%)`, a hairline border and soft shadow, in light and dark mode. Springs, press-scale, haptics (`navigator.vibrate`) and a pulsing glass mic orb. This build is web-only (Next.js static export), so the native iOS `GlassView` is not used. A React Native / Expo port of the core logic lives on the `expo-wip` branch.

## Docker / deploy

- `docker compose up`: multi-stage build (Node 22 → static export → `nginx:alpine` on port 3000, SPA fallback). Every variable has a default (`${APP_PORT:-3000}`); `.env.example` lists them.
- GitHub Pages: `.github/workflows/pages.yml` builds the same code with `EXPO_BASE_URL=/khatavaani` and deploys `out/`. Docker serves at `/`.

## Limitations (honest)

- **General-knowledge answers need your own AI key**; without one the app says it cannot answer. Browser voices vary by device (Chrome desktop and Android usually have good Hindi voices; swap in a premium TTS behind `speak()` in `voice.ts`).
- **Web Speech needs internet in Chrome** (Chrome sends audio to Google). Offline, use the typed form. Safari/Firefox have little or no support.
- Voice and the microphone need **https or localhost**. On plain http at another address the app still works, with a message and the typed form.
- **Tamper-evident, not tamper-proof.** Someone with full control of the device can rebuild the whole chain. Keep backups elsewhere.
- Data is per-browser (no sync between devices yet). Clearing site data erases it, so export backups.
- Hinglish spelling is endless: the rules parser covers common phrasing; anything unsure is not saved.

## Roadmap

Multi-device sync with end-to-end encryption · Whisper / Indic STT engine behind the same `SttEngine` interface for offline voice ·
anchoring the chain head (e.g. daily WhatsApp/email digest) · more languages (Marathi, Tamil, Bengali) · GST-ready exports · shop staff roles.

## License

MIT, see [LICENSE](LICENSE).

## Voice reliability, languages and sign-in (latest)

- **One voice controller** (`src/lib/voiceController.ts`): `recognition.start()` runs synchronously inside the tap; the optional clip recorder starts only after the browser's `audiostart` and is skipped on Android. A new recognizer per tap, double-start guard, stop after about 1.5 s of silence, one automatic retry on `no-speech`, one retry in `en-IN` on `language-not-supported`. Every error code maps to a visible message with a next step (`src/lib/voiceEnv.ts`). 30 unit tests use a mocked `SpeechRecognition`.
- **Voice check** (Settings, and shown after a failure): secure context, SpeechRecognition support, mic permission, browser family, last error, and a live Test button.
- **Demo mode** on Home plays the three example sentences through the real parser and ledger. Demo ledger loads on first visit; "Clear all data" never re-seeds.
- **Listening languages**: English (base), Hindi and 11 other Indian languages. Replies are in English or Hindi. Offline rules understand Hindi, English and Hinglish best; other languages need the optional AI key.
- **Google sign-in (optional)** via Supabase, no extra dependency. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public values) at build time, enable the Google provider in Supabase, and add the site URL to Supabase's redirect list. Without them the app shows "Sign-in key not set". The ledger stays on the device.
- `Permissions-Policy: microphone=(self)` is sent by Next (Vercel) and nginx (Docker).
