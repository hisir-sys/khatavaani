// Browser detection, user-facing messages for every voice error, and the language list.
import type { VoiceErrorCode } from "./voiceController";

export type BrowserFamily =
  | "chrome-android" | "chrome-desktop" | "edge" | "samsung" | "safari" | "firefox" | "ios-chrome" | "in-app" | "other";

export function browserFamily(ua: string): BrowserFamily {
  if (/FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|MicroMessenger|; wv\)|GSA\//i.test(ua)) return "in-app";
  if (/CriOS/i.test(ua)) return "ios-chrome";
  if (/FxiOS|Firefox/i.test(ua)) return "firefox";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/Edg\//i.test(ua)) return "edge";
  if (/Chrome\//i.test(ua)) return /Android/i.test(ua) ? "chrome-android" : "chrome-desktop";
  if (/Safari\//i.test(ua)) return "safari";
  return "other";
}

/** Browsers where Web Speech recognition is missing or unreliable: show the "open in Chrome" banner. */
export const NO_STT_FAMILIES: BrowserFamily[] = ["firefox", "ios-chrome", "in-app"];
export const isAndroid = (ua: string) => /Android/i.test(ua);

type Msg = { hi: string; en: string };

/** Every error code has a message and a clear next step, in both UI languages. */
export const VOICE_MESSAGES: Record<VoiceErrorCode, Msg> = {
  "not-allowed": {
    en: "Microphone is blocked. Tap the lock icon in the address bar, allow Microphone, then try again. Or type below.",
    hi: "माइक बंद है। एड्रेस बार में लॉक आइकन दबाकर माइक की अनुमति दें और फिर कोशिश करें। या नीचे टाइप करें।",
  },
  "service-not-allowed": {
    en: "This browser or device does not allow speech recognition. Open the link in Chrome, or type below.",
    hi: "इस ब्राउज़र में आवाज़ पहचान की अनुमति नहीं है। Chrome में खोलें या नीचे टाइप करें।",
  },
  "audio-capture": {
    en: "No microphone was found, or another app is using it. Close other apps that use the mic and try again.",
    hi: "माइक नहीं मिला या कोई दूसरा ऐप उसे इस्तेमाल कर रहा है। दूसरे ऐप बंद करके फिर कोशिश करें।",
  },
  network: {
    en: "Speech recognition needs internet. Check your connection and try again, or type below.",
    hi: "आवाज़ पहचान के लिए इंटरनेट चाहिए। कनेक्शन देखें और फिर कोशिश करें, या नीचे टाइप करें।",
  },
  "no-speech": {
    en: "I did not hear anything. Hold the phone closer and speak right after tapping the mic.",
    hi: "कुछ सुनाई नहीं दिया। फ़ोन पास रखें और माइक दबाते ही बोलें।",
  },
  "language-not-supported": {
    en: "This browser cannot listen in that language. Switch the listening language in Settings, or type below.",
    hi: "यह ब्राउज़र इस भाषा में नहीं सुन सकता। सेटिंग में सुनने की भाषा बदलें, या टाइप करें।",
  },
  aborted: { en: "Listening was cancelled.", hi: "सुनना रोक दिया गया।" },
  unsupported: {
    en: "Voice input is not available in this browser. Open this link in Chrome, or type below.",
    hi: "इस ब्राउज़र में आवाज़ नहीं चलती। इस लिंक को Chrome में खोलें, या नीचे टाइप करें।",
  },
  insecure: {
    en: "The microphone only works on https or localhost. Open the secure link, or type below.",
    hi: "माइक सिर्फ़ https या localhost पर चलता है। सुरक्षित लिंक खोलें, या नीचे टाइप करें।",
  },
  "start-failed": {
    en: "The microphone could not start. Tap once more. If it keeps failing, reload the page.",
    hi: "माइक शुरू नहीं हो पाया। एक बार और दबाएँ। फिर भी न चले तो पेज रीलोड करें।",
  },
  unknown: {
    en: "Voice input failed for an unknown reason. Try again, or type below. The Voice check in Settings shows details.",
    hi: "आवाज़ में कोई गड़बड़ हुई। फिर कोशिश करें या टाइप करें। सेटिंग के Voice check में ब्यौरा दिखेगा।",
  },
};

export const voiceMessage = (code: VoiceErrorCode, hi: boolean) => (hi ? VOICE_MESSAGES[code].hi : VOICE_MESSAGES[code].en);

export const FAMILY_BANNER: Msg = {
  en: "Voice input does not work in this browser. Open this link in Chrome (on Android or desktop). You can still type below.",
  hi: "इस ब्राउज़र में आवाज़ नहीं चलती। इस लिंक को Chrome (Android या कंप्यूटर) में खोलें। नीचे टाइप तो कर ही सकते हैं।",
};

/** Listening languages. English is the base; the app replies in English or Hindi. */
export interface SpeechLang {
  code: string;
  native: string;
  english: string;
}
export const SPEECH_LANGS: SpeechLang[] = [
  { code: "en-IN", native: "English", english: "English (India)" },
  { code: "hi-IN", native: "हिन्दी", english: "Hindi" },
  { code: "bn-IN", native: "বাংলা", english: "Bengali" },
  { code: "mr-IN", native: "मराठी", english: "Marathi" },
  { code: "gu-IN", native: "ગુજરાતી", english: "Gujarati" },
  { code: "ta-IN", native: "தமிழ்", english: "Tamil" },
  { code: "te-IN", native: "తెలుగు", english: "Telugu" },
  { code: "kn-IN", native: "ಕನ್ನಡ", english: "Kannada" },
  { code: "ml-IN", native: "മലയാളം", english: "Malayalam" },
  { code: "pa-IN", native: "ਪੰਜਾਬੀ", english: "Punjabi" },
  { code: "ur-IN", native: "اردو", english: "Urdu" },
  { code: "or-IN", native: "ଓଡ଼ିଆ", english: "Odia" },
  { code: "as-IN", native: "অসমীয়া", english: "Assamese" },
];
