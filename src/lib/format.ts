export const rupees = (n: number) => "₹" + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const num = (n: number) => Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const whenShort = (ts: number) =>
  new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const whenDay = (ts: number) =>
  new Date(ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

/** wa.me link. Uses the saved phone (10-digit Indian numbers get +91). */
export function waLink(phone: string | undefined, text: string): string {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = "91" + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export const reminderText = (name: string, balance: number, lang: string) =>
  lang === "hi-IN"
    ? `नमस्ते ${name} जी, आपका ${rupees(balance)} बाकी है। कृपया सुविधा से दे दीजिए। धन्यवाद 🙏`
    : `Hello ${name}, a gentle reminder: ${rupees(balance)} is pending on your account. Please pay when convenient. Thank you 🙏`;

/** Small haptic tap where the browser supports it; silent no-op elsewhere. */
export function haptic(ms = 12) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
  } catch {
    /* ignore */
  }
}
