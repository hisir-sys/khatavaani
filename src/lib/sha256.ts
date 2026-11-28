// SHA-256. Uses crypto.subtle when available (https / localhost) and falls back to a
// pure-JS implementation on plain-http origins, where crypto.subtle is undefined.

function primes(n: number): number[] {
  const out: number[] = [];
  for (let c = 2; out.length < n; c++) if (out.every((p) => c % p !== 0)) out.push(c);
  return out;
}
const frac32 = (x: number) => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
const P = primes(64);
const K = P.map((p) => frac32(Math.cbrt(p)));
const H0 = P.slice(0, 8).map((p) => frac32(Math.sqrt(p)));
const ror = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** Pure-JS SHA-256 of raw bytes, returned as lowercase hex. */
export function sha256Bytes(msg: Uint8Array): string {
  const l = msg.length;
  const padLen = ((l + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(msg);
  buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, Math.floor(l / 0x20000000));
  dv.setUint32(padLen - 4, (l << 3) >>> 0);
  const h = H0.slice();
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = ror(a, 7) ^ ror(a, 18) ^ (a >>> 3);
      const s1 = ror(b, 17) ^ ror(b, 19) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  return h.map((x) => x.toString(16).padStart(8, "0")).join("");
}

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** SHA-256 of bytes: native when possible, pure JS otherwise. */
export async function sha256OfBytes(bytes: Uint8Array): Promise<string> {
  try {
    const subtle = typeof globalThis !== "undefined" ? globalThis.crypto?.subtle : undefined;
    if (subtle) {
      const copy = new Uint8Array(bytes); // plain ArrayBuffer-backed copy
      return hex(await subtle.digest("SHA-256", copy));
    }
  } catch {
    /* fall through to pure JS */
  }
  return sha256Bytes(bytes);
}

/** SHA-256 of a UTF-8 string. */
export function sha256(s: string): Promise<string> {
  return sha256OfBytes(new TextEncoder().encode(s));
}

/** Decode a data: URL into raw bytes. */
export function dataUrlToBytes(url: string): Uint8Array {
  const b64 = url.slice(url.indexOf(",") + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Hash of a stored voice clip (data URL). */
export function hashDataUrl(url: string): Promise<string> {
  return sha256OfBytes(dataUrlToBytes(url));
}
