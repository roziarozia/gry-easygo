'use client';

import posthog from 'posthog-js';

// Token projektu PostHog ze zmiennej POSTHOG_PROJECT_TOKEN (Vercel), udostępnianej
// w przeglądarce przez next.config.js. Ten sam token trafia do /eg-analytics.js
// (app/eg-analytics.js/route.js, strony HTML otwierane bez ramki).
const projectToken = process.env.POSTHOG_PROJECT_TOKEN;
// Dane idą przez easywonders.pl/ingest (przekierowanie w next.config.js), nie prosto do PostHoga,
// żeby blokery reklam ich nie ucinały.
const posthogHost = '/ingest';
// Ten sam klucz decyzji co w ConsentPixel.js i app/eg-analytics.js/route.js
const CONSENT_KEY = 'easygo_zgoda_cookies';

export const analyticsEnabled = Boolean(projectToken && posthogHost);

const enabled = typeof window !== 'undefined' && analyticsEnabled;

// Zgoda z banera (RODO): PostHog nic nie wysyła ani nie zapisuje, dopóki użytkownik
// nie kliknie "Zaakceptuj wszystkie". Wołane przy starcie i po każdej zmianie decyzji
// w ConsentPixel. opt_in_capturing sam wysyła odsłonę bieżącej strony.
export function syncPostHogConsent() {
  if (!enabled) return;
  let v = null;
  try { v = localStorage.getItem(CONSENT_KEY); } catch (e) {}
  const status = posthog.get_explicit_consent_status();
  if (v === 'all' || v === 'accepted') {
    if (status !== 'granted') posthog.opt_in_capturing({ captureEventName: false });
    identifyLoggedInUser();
  } else if (status === 'granted') {
    posthog.opt_out_capturing();
  }
}

// Zalogowani (po zgodzie): na każdej stronie łączymy wizytę z kontem z Supabase, także
// u osób, które zalogowały się dawno temu i dziś nie przechodzą przez /logowanie ani /konto.
// Sesję czytamy z localStorage (ten sam klucz, którego używa Supabase), bez zapytań do bazy.
const SB_AUTH_KEY = 'sb-svjrdyxwqznbzxqeytdn-auth-token';
export function identifyLoggedInUser() {
  if (!enabled || posthog.get_explicit_consent_status() !== 'granted') return;
  let user = null;
  try {
    const raw = localStorage.getItem(SB_AUTH_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    user = parsed && (parsed.user || (parsed.currentSession && parsed.currentSession.user));
  } catch (e) {}
  if (user && user.id && posthog.get_distinct_id() !== user.id) {
    posthog.identify(user.id, { email: user.email });
  }
}

// Bezpieczeństwo: po kliknięciu linku z maila (potwierdzenie konta, logowanie, nowe hasło) adres strony
// na chwilę zawiera klucze logowania Supabase (po znaku # albo w ?code=…). Nie mogą trafić do statystyk,
// więc przed wysłaniem każdego zdarzenia ucinamy z adresów wszystko po # i usuwamy parametry z kluczami.
// Ta sama funkcja jest w app/eg-analytics.js/route.js — zmieniać razem.
const SECRET_PARAMS = ['code', 'token', 'token_hash', 'access_token', 'refresh_token'];
function cleanUrl(v) {
  if (typeof v !== 'string' || v.indexOf('http') !== 0) return v;
  try {
    const u = new URL(v);
    if (v.indexOf('#') === -1 && !SECRET_PARAMS.some((p) => u.searchParams.has(p))) return v;
    u.hash = '';
    SECRET_PARAMS.forEach((p) => u.searchParams.delete(p));
    return u.toString();
  } catch (e) {
    return v.split('#')[0];
  }
}
function scrubEvent(ev) {
  if (!ev) return ev;
  const p = ev.properties || {};
  [p, ev.$set, ev.$set_once, p.$set, p.$set_once].forEach((bag) => {
    if (bag && typeof bag === 'object') Object.keys(bag).forEach((k) => { bag[k] = cleanUrl(bag[k]); });
  });
  return ev;
}

if (enabled) {
  posthog.init(projectToken, {
    api_host: posthogHost,
    ui_host: 'https://eu.posthog.com',
    defaults: '2026-05-30',
    person_profiles: 'identified_only',
    capture_exceptions: true,
    debug: process.env.NODE_ENV === 'development',
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,
    before_send: scrubEvent,
  });
  syncPostHogConsent();
  // logowanie lub wylogowanie w innej karcie
  window.addEventListener('storage', (e) => { if (e.key === SB_AUTH_KEY) identifyLoggedInUser(); });
}

export default function PostHogInit() {
  return null;
}
