// Optional "Sign in with Google" through Supabase Auth, with no extra dependency.
// Uses Supabase's hosted OAuth redirect (implicit flow) and its REST endpoints.
// The URL and publishable (anon) key are public by design; they come from NEXT_PUBLIC_* env vars.
// Without them the UI shows "sign-in not set" and the app works exactly the same, fully offline.
// The ledger itself never leaves the device; sign-in only identifies the shop owner.

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const authConfigured = () => !!SUPABASE_URL && !!SUPABASE_KEY;

const KEY = "kv-session-v1";

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number; // seconds
  user: { id: string; email: string; name: string; avatar: string };
}

// sb_publishable_ keys are not JWTs, so they go only in `apikey`; Authorization carries the user token when there is one.
const headers = (token?: string): Record<string, string> => ({ apikey: SUPABASE_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });

function mapUser(u: any): Session["user"] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const m = u?.user_metadata ?? {};
  return { id: u?.id ?? "", email: u?.email ?? "", name: m.full_name || m.name || (u?.email ?? "").split("@")[0], avatar: m.avatar_url || m.picture || "" };
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
const save = (s: Session | null) => {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

/** Redirect to Google via Supabase. `back` must be in Supabase's redirect allow-list. */
export function signInWithGoogle(back: string) {
  if (!authConfigured()) return;
  const u = `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
  window.location.assign(u);
}

/** Call once on page load: picks up #access_token=… after the Google round trip. */
export async function completeSignIn(): Promise<Session | null> {
  if (!authConfigured() || typeof window === "undefined") return null;
  const h = window.location.hash;
  if (!h.includes("access_token=")) return null;
  const p = new URLSearchParams(h.replace(/^#/, ""));
  const access = p.get("access_token");
  const refresh = p.get("refresh_token") ?? "";
  const expiresIn = Number(p.get("expires_in") ?? 3600);
  history.replaceState(null, "", window.location.pathname + window.location.search); // never leave the token in the URL
  if (!access) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: headers(access) });
    if (!r.ok) return null;
    const s: Session = { access_token: access, refresh_token: refresh, expires_at: Math.floor(Date.now() / 1000) + expiresIn, user: mapUser(await r.json()) };
    save(s);
    return s;
  } catch {
    return null;
  }
}

/** Restore a saved session, refreshing it if expired. Offline or failing refresh keeps the saved identity. */
export async function restoreSession(): Promise<Session | null> {
  const s = loadSession();
  if (!s || !authConfigured()) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: headers(), body: JSON.stringify({ refresh_token: s.refresh_token }) });
    if (!r.ok) {
      if (r.status === 400 || r.status === 401) { save(null); return null; }
      return s;
    }
    const j = await r.json();
    const n: Session = { access_token: j.access_token, refresh_token: j.refresh_token ?? s.refresh_token, expires_at: Math.floor(Date.now() / 1000) + Number(j.expires_in ?? 3600), user: mapUser(j.user) };
    save(n);
    return n;
  } catch {
    return s;
  }
}

export async function signOut(): Promise<void> {
  const s = loadSession();
  save(null);
  if (s && authConfigured()) {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: headers(s.access_token) });
    } catch {
      /* already signed out locally */
    }
  }
}
