/** Indian phone numbers -> digits for wa.me links. */

export interface Phone {
  /** digits with country code, e.g. 919876543210 (what wa.me wants) */
  digits: string;
  /** friendly form, e.g. "+91 98765 43210" */
  display: string;
}

export function normalizePhone(input: string): Phone | null {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  const hasPlus = raw.startsWith('+');
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 13 && d.startsWith('091')) d = d.slice(1);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) d = '91' + d;
  if (d.length === 12 && d.startsWith('91') && /^[6-9]/.test(d.slice(2))) {
    return { digits: d, display: `+91 ${d.slice(2, 7)} ${d.slice(7)}` };
  }
  // other countries: only when typed with an explicit + and a plausible length
  if (hasPlus && d.length >= 8 && d.length <= 15 && !d.startsWith('91')) {
    return { digits: d, display: '+' + d };
  }
  return null;
}

export function whatsappLink(phone: Phone | null, text: string): string {
  const q = '?text=' + encodeURIComponent(text);
  return phone ? `https://wa.me/${phone.digits}${q}` : `https://wa.me/${q}`;
}

export function reminderText(opts: {
  lang: 'hi' | 'en';
  name: string;
  amount: string;
  shop?: string;
}): string {
  const shop = (opts.shop ?? '').trim();
  if (opts.lang === 'en') {
    return `Hello ${opts.name}${shop ? `, from ${shop}` : ''}: your balance of ${opts.amount} is pending. Please clear it when convenient. Thank you 🙏`;
  }
  return `नमस्ते ${opts.name} जी, ${shop ? `${shop} में ` : ''}आपका ${opts.amount} बाकी है। कृपया सुविधा से चुका दीजिए। धन्यवाद 🙏`;
}
