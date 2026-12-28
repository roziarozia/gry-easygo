'use client';
import { useEffect, useRef, useState } from 'react';
import posthog from 'posthog-js';
import { analyticsEnabled } from '../PostHogInit';
import { gaEvent } from '../ConsentPixel';
import { readSource } from '../../lib/zrodlo';

function identifyUser(user, fallbackRole) {
  if (!analyticsEnabled || !user || !user.id) return;
  posthog.identify(user.id, {
    email: user.email,
    role: user.user_metadata && user.user_metadata.role ? user.user_metadata.role : fallbackRole,
  });
}

// Logowanie na TEJ domenie — sesja zapisuje się pod nią,
// dzięki czemu katalog (na tej samej domenie) widzi zalogowanego użytkownika.
const SUPABASE_URL = 'https://svjrdyxwqznbzxqeytdn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_TNCq1UAMAvLO0Z5Mt8QOig_OvsxhhyJ';
const REDIRECT_AFTER = '/';   // ścieżka względna — działa pod każdą domeną

export default function Logowanie({ searchParams }) {
  // Tryb od pierwszej klatki: link „Załóż konto” (?rejestracja) od razu pokazuje rejestrację,
  // a nie przez chwilę „Miło nam, że wracasz. Zaloguj się” (na telefonie trwało to sekundę-dwie).
  const sp = searchParams || {};
  const [mode, setMode] = useState(
    Object.prototype.hasOwnProperty.call(sp, 'rejestracja') || sp.powrot === 'oferta' ? 'signup' : 'login'
  );                                                  // 'login' | 'signup'
  const [role, setRole] = useState('student');     // 'student' | 'teacher'
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offer, setOffer] = useState(null);        // baner powrotu z oferty
  const [sentTo, setSentTo] = useState('');        // po rejestracji: adres, na który wysłaliśmy link
  const [needConfirm, setNeedConfirm] = useState(''); // logowanie na niepotwierdzone konto: adres do ponownej wysyłki
  const [resendState, setResendState] = useState(''); // '' | 'busy' | 'ok' | 'err'
  const emailRef = useRef(null);
  const passRef = useRef(null);
  const [inApp, setInApp] = useState(null);         // przeglądarka wbudowana w aplikację (Facebook, Instagram…): { name, android }
  const [copied, setCopied] = useState(false);
  const [inAppHelp, setInAppHelp] = useState(false);  // podpowiedź pokazujemy dopiero po kliknięciu „Kontynuuj z Google”
  const [news, setNews] = useState(false);          // dobrowolna zgoda na newsletter (domyślnie NIE zaznaczona)
  const sbRef = useRef(null);

  // Przeglądarka wbudowana w aplikację (Facebook, Instagram, Messenger, TikTok): Google blokuje tam
  // logowanie („Kontynuuj z Google” nie zadziała). Pokazujemy wtedy podpowiedź, jak otworzyć stronę
  // w zwykłej przeglądarce — albo założyć konto e-mailem i hasłem, co działa wszędzie.
  useEffect(() => {
    try {
      const ua = navigator.userAgent || '';
      let name = '';
      if (/Instagram/i.test(ua)) name = 'Instagram';
      else if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) name = /Messenger|MESSENGER/.test(ua) ? 'Messenger' : 'Facebook';
      else if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) name = 'TikTok';
      if (name) {
        setInApp({ name, android: /Android/i.test(ua) });
        if (analyticsEnabled) posthog.capture('login_in_app_browser', { in_app: name });
      }
    } catch (err) {}
  }, []);

  function copyLink() {
    if (analyticsEnabled) posthog.capture('login_in_app_copy_link', { in_app: inApp && inApp.name });
    const url = window.location.href;
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2500); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(done, fallback); return; }
    } catch (err) {}
    fallback();
    function fallback() {
      try {
        const t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', '');
        t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
        document.execCommand('copy'); document.body.removeChild(t); done();
      } catch (err) { window.prompt('Skopiuj ten link:', url); }
    }
  }

  function chromeIntent() {
    const l = window.location;
    return 'intent://' + l.host + l.pathname + l.search + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(l.href) + ';end';
  }

  // wczytaj supabase-js z CDN i utwórz klienta
  useEffect(() => {
    function init() {
      if (window.supabase && !sbRef.current) {
        sbRef.current = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        function handleSession(session) {
          identifyUser(session.user);
          try {
            const oauthFlow = sessionStorage.getItem('eg_oauth_flow');
            if (oauthFlow) {
              sessionStorage.removeItem('eg_oauth_flow');
              if (analyticsEnabled) posthog.capture('user_logged_in', { auth_method: 'google' });
              if (oauthFlow === 'signup') gaEvent('sign_up', { method: 'google' });
            }
          } catch (err) {}
          // Po powrocie z Google adres nie ma już ?powrot, więc cel zapamiętujemy przed wyjściem do Google.
          let cel = backTarget();
          try {
            const zap = sessionStorage.getItem('eg_powrot');
            if (zap) {
              sessionStorage.removeItem('eg_powrot');
              if (cel === REDIRECT_AFTER && zap.charAt(0) === '/' && zap.charAt(1) !== '/') cel = zap;
            }
          } catch (err) {}
          window.location.href = cel;
        }
        // jeśli już zalogowany — przekieruj od razu
        sbRef.current.auth.getSession().then(function (r) {
          if (r && r.data && r.data.session) handleSession(r.data.session);
        });
        // po powrocie z Google token przychodzi w URL i Supabase zapisuje sesję asynchronicznie —
        // nasłuchuj zmiany stanu i przekieruj gdy sesja się pojawi (SIGNED_IN)
        sbRef.current.auth.onAuthStateChange(function (event, session) {
          if (session) handleSession(session);
        });
      }
    }
    // Zapas: gdy CDN nie odpowie (awaria, blokada w sieci, wolny internet), po 4 s
    // tworzymy klienta z biblioteki wbudowanej w stronę — logowanie działa dalej.
    let zapasUzyty = false;
    function zapas() {
      if (sbRef.current || zapasUzyty) return;
      zapasUzyty = true;
      import('@supabase/supabase-js').then(function (mod) {
        if (!window.supabase) window.supabase = { createClient: mod.createClient };
        init();
      }).catch(function () {});
    }
    if (window.supabase) { init(); }
    else {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload = init;
      s.onerror = zapas;
      document.head.appendChild(s);
      setTimeout(zapas, 4000);
    }
    // obsługa parametrów: ?rejestracja, ?rola=lektor/uczen, ?powrot=oferta
    const qs = window.location.search || '';
    const params = new URLSearchParams(qs);
    if (qs.indexOf('rejestracja') !== -1 || window.location.hash.indexOf('rejestracja') !== -1) setMode('signup');
    const rola = params.get('rola');
    if (rola === 'lektor') setRole('teacher');
    if (rola === 'uczen') setRole('student');
    if (exercisePath(params.get('powrot')) && qs.indexOf('rejestracja') !== -1) {
      setOffer({ title: 'Zakładasz darmowe konto.', text: 'Od razu dostaniesz 14 dni pełnego dostępu do wszystkich ćwiczeń, bez podawania karty.' });
    }
    if (params.get('powrot') === 'oferta') {
      setMode('signup');
      setOffer(rola === 'lektor'
        ? { title: 'Zakładasz konto lektora.', text: 'Zarejestruj się poniżej (rola „Lektor” jest już wybrana). Od razu dostaniesz 14 dni pełnej wersji za darmo i możesz dodać do 5 uczniów. Wybrana subskrypcja jest zapamiętana, a płatność zacznie się dopiero po okresie próbnym.' }
        : { title: 'Zakładasz konto indywidualne.', text: 'Zarejestruj się poniżej (rola „Uczeń” jest już wybrana). Od razu dostaniesz 14 dni pełnej wersji za darmo. Wybrana subskrypcja jest zapamiętana, a płatność zacznie się dopiero po okresie próbnym.' });
    }
  }, []);

  // Powrót do konkretnego ćwiczenia (z kłódki w ćwiczeniu). Tylko adresy /cwiczenie/nazwa
  // i /matura/nazwa (matura ustna i wypracowania podają je bez ukośnika na początku),
  // żeby link logowania nie mógł przekierować nigdzie indziej.
  function exercisePath(p) {
    if (!p) return '';
    if (/^\/cwiczenie\/[a-z0-9-]+$/.test(p)) return p;
    const m = /^\/?matura\/([a-z0-9-]+)$/.exec(p);
    return m ? '/matura/' + m[1] : '';
  }

  function backTarget() {
    const params = new URLSearchParams(window.location.search || '');
    const ex = exercisePath(params.get('powrot'));
    if (ex) return ex;
    if (params.get('powrot') === 'matura') return '/matura';
    return params.get('powrot') === 'oferta' ? '/oferta' : REDIRECT_AFTER;
  }

  // Czeka (maks. ok. 10 s), aż klient Supabase będzie gotowy — zamiast od razu pokazywać błąd.
  async function czekajNaSb() {
    for (let i = 0; i < 50 && !sbRef.current; i++) await new Promise(function (r) { setTimeout(r, 200); });
    return sbRef.current;
  }

  async function submit() {
    const sb = await czekajNaSb();
    if (!sb) { setMsg({ text: 'Nie udało się połączyć. Odśwież stronę i spróbuj jeszcze raz.', type: 'err' }); return; }
    const email = (emailRef.current.value || '').trim();
    const password = passRef.current.value || '';
    if (!email || !password) { setMsg({ text: 'Podaj e-mail i hasło.', type: 'err' }); return; }
    if (mode === 'signup' && password.length < 6) { setMsg({ text: 'Hasło musi mieć co najmniej 6 znaków.', type: 'err' }); return; }
    setBusy(true); setMsg({ text: '', type: '' }); setNeedConfirm(''); setResendState('');
    try {
      if (mode === 'login') {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        identifyUser(data && data.user);
        if (analyticsEnabled) {
          posthog.capture('user_logged_in', {
            auth_method: 'password',
            returned_to_offer: backTarget() === '/oferta',
          });
        }
        setMsg({ text: 'Zalogowano! Przekierowuję…', type: 'ok' });
        setTimeout(() => { window.location.href = backTarget(); }, 800);
      } else {
        const { data, error } = await sb.auth.signUp({
          email, password,
          options: { data: { role: role, newsletter: news, newsletter_text: NEWS_TEXT, signup_source: readSource() }, emailRedirectTo: backTarget() },
        });
        if (error) throw error;
        // Adres jest już zarejestrowany (np. konto założone przez Google): Supabase nie zwraca wtedy błędu,
        // tylko „pustego” użytkownika bez tożsamości. Zamiast mylącego „Sprawdź skrzynkę” mówimy wprost, co zrobić.
        if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setMode('login');
          setMsg({ text: 'Konto z tym adresem już istnieje. Jeśli było zakładane przez Google, kliknij „Kontynuuj z Google” poniżej. Jeśli zakładane było z hasłem, zaloguj się hasłem (albo kliknij „Nie pamiętasz hasła?”).', type: 'err' });
          if (analyticsEnabled) posthog.capture('signup_existing_account', { account_role: role });
          return;
        }
        identifyUser(data && data.user, role);
        gaEvent('sign_up', { method: 'password', account_role: role });
        if (analyticsEnabled) {
          posthog.capture('user_signed_up', {
            auth_method: 'password',
            account_role: role,
            returned_to_offer: backTarget() === '/oferta',
          });
        }
        // zamiast małego komunikatu na dole — osobny, wyraźny ekran „Sprawdź skrzynkę”
        setMsg({ text: '', type: '' });
        setResendState('');
        setSentTo(email);
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e2) { window.scrollTo(0, 0); }
      }
    } catch (err) {
      let m = err.message || 'Coś poszło nie tak.';
      if (/Invalid login credentials/i.test(m)) {
        m = 'Nieprawidłowy e-mail lub hasło. Jeśli zakładasz konto przez Google, użyj przycisku „Kontynuuj z Google” zamiast hasła.';
        // Zapisujemy nieudaną próbę: jeśli ta osoba przez godzinę na pewno się nie zaloguje,
        // automatycznie dostanie od nas jeden mail z instrukcją ustawienia nowego hasła.
        if (mode === 'login') { try { sb.rpc('eg_login_failed', { p_email: email }).then(() => {}, () => {}); } catch (e3) { /* nic */ } }
      }
      if (/already registered/i.test(m)) m = 'To konto już istnieje. Zaloguj się.';
      if (/Email not confirmed/i.test(m)) { m = 'Twój adres e-mail nie jest jeszcze potwierdzony. Kliknij link z wiadomości, którą wysłaliśmy po rejestracji (sprawdź też spam).'; setNeedConfirm(email); }
      setMsg({ text: m, type: 'err' });
      if (analyticsEnabled) posthog.captureException(err, { auth_flow: mode });
    } finally { setBusy(false); }
  }

  // ponowne wysłanie linku potwierdzającego (po rejestracji albo przy próbie logowania na niepotwierdzone konto)
  async function resend(addr) {
    const sb = await czekajNaSb();
    if (!sb || !addr) return;
    setResendState('busy');
    try {
      const { error } = await sb.auth.resend({ type: 'signup', email: addr, options: { emailRedirectTo: backTarget() } });
      if (error) throw error;
      setResendState('ok');
      if (analyticsEnabled) posthog.capture('signup_email_resent');
    } catch (err) {
      setResendState('err');
      if (analyticsEnabled) posthog.captureException(err, { auth_flow: 'resend_confirmation' });
    }
  }

  async function google() {
    if (inApp) {
      // w przeglądarce aplikacji Google i tak zablokuje logowanie — zamiast tego pokaż podpowiedź pod przyciskiem
      setInAppHelp(true);
      if (analyticsEnabled) posthog.capture('oauth_blocked_in_app', { in_app: inApp.name, auth_flow: mode });
      setTimeout(() => { try { document.getElementById('egInApp').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) {} }, 50);
      return;
    }
    const sb = await czekajNaSb();
    if (!sb) { setMsg({ text: 'Nie udało się połączyć. Odśwież stronę i spróbuj jeszcze raz.', type: 'err' }); return; }
    setMsg({ text: '', type: '' });
    try {
      // Google musi wrócić na /logowanie (tu jest klient Supabase, który przechwyci token z URL
      // i zapisze sesję pod gry.easygo); stąd useEffect przekieruje dalej na stronę główną.
      try { sessionStorage.setItem('eg_oauth_flow', mode); sessionStorage.setItem('eg_powrot', backTarget()); } catch (err) {}
      if (analyticsEnabled) posthog.capture('oauth_login_started', { auth_provider: 'google', auth_flow: mode });
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/logowanie' } });
      if (error) throw error;
    } catch (err) {
      setMsg({ text: 'Logowanie Google nie jest jeszcze skonfigurowane.', type: 'err' });
      if (analyticsEnabled) posthog.captureException(err, { auth_flow: 'google_oauth' });
    }
  }

  async function forgot(e) {
    e.preventDefault();
    const sb = await czekajNaSb();
    if (!sb) { setMsg({ text: 'Nie udało się połączyć. Odśwież stronę i spróbuj jeszcze raz.', type: 'err' }); return; }
    const email = (emailRef.current.value || '').trim();
    if (!email) { setMsg({ text: 'Wpisz najpierw swój adres e-mail powyżej, a wyślemy link do zmiany hasła.', type: 'err' }); emailRef.current.focus(); return; }
    const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/konto?reset=1' });
    if (r.error) {
      setMsg({ text: 'Nie udało się wysłać linku: ' + r.error.message, type: 'err' });
      if (analyticsEnabled) posthog.captureException(r.error, { auth_flow: 'password_reset' });
      return;
    }
    if (analyticsEnabled) posthog.capture('password_reset_requested');
    setMsg({ text: 'Wysłaliśmy link do zmiany hasła na ' + email + '. Sprawdź skrzynkę (także spam).', type: 'ok' });
  }

  const roleBtn = (r, label) => (
    <button type="button" className={role === r ? 'active' : ''} data-role={r} onClick={() => setRole(r)}>{label}</button>
  );

  const resendInfo = resendState === 'busy' ? 'Wysyłam…'
    : resendState === 'ok' ? 'Gotowe! Wysłaliśmy nowy link. Sprawdź skrzynkę.'
    : resendState === 'err' ? 'Nie udało się wysłać. Odczekaj minutę i spróbuj ponownie.' : '';

  return (
    <div className="eg-wrap">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="eg-shell">
        {/* LEWA KARTA — powitanie */}
        <aside className="eg-hello">
          <a className="eg-logo" href="/" title="Powrót na stronę główną"><span className="e">Easy</span><span className="w">Wonders</span></a>
          <h1 className="eg-hello-h">Witaj w <span style={{ whiteSpace: 'nowrap' }}>EasyWonders <span className="eg-heart">&#9829;</span></span></h1>
          <p className="eg-hello-lead">{mode === 'login'
            ? 'Miło nam, że wracasz. Zaloguj się i ćwicz dalej, a my zadbamy o Twoje postępy.'
            : 'Załóż konto i przez 14 dni korzystaj z pełnej wersji za darmo, bez podawania karty. Potem sam/a decydujesz, czy wybierasz subskrypcję, czy zostajesz przy darmowych ćwiczeniach.'}</p>
          <ul className="eg-hello-list">
            <li><strong>Wszystko w jednym miejscu</strong><span>Gramatyka, słownictwo, czytanki, słuchanki i speaking na poziomach od A1 do C1.</span></li>
            <li><strong>Wynik od razu</strong><span>Każde ćwiczenie sprawdza się samo i wyjaśnia, skąd wziął się błąd.</span></li>
            <li><strong>Postępy zawsze pod ręką</strong><span>Wyniki i zrobione ćwiczenia zapisują się na Twoim koncie.</span></li>
            <li><strong>Dla lektorów</strong><span>Praca domowa zadawana jednym kliknięciem i podgląd postępów każdego ucznia.</span></li>
          </ul>
        </aside>

        {/* PRAWA KARTA — logowanie / rejestracja / potwierdzenie */}
        <main className="eg-card">
          {sentTo ? (
            <div className="eg-sent">
              <div className="eg-sent-badge">Ostatni krok</div>
              <h2 className="eg-sent-h">Sprawdź swoją skrzynkę</h2>
              <p className="eg-sent-p">Wysłaliśmy link potwierdzający na adres:</p>
              <p className="eg-sent-mail">{sentTo}</p>
              <p className="eg-sent-p">Kliknij go, żeby aktywować konto. Potem możesz od razu zacząć ćwiczyć.</p>
              <div className="eg-sent-tip">
                <strong>Nie widzisz wiadomości?</strong>
                <span>Zajrzyj do folderu Spam albo do zakładki Oferty lub Powiadomienia. Wiadomość przychodzi zwykle w ciągu minuty.</span>
              </div>
              <button className="eg-btn" disabled={resendState === 'busy'} onClick={() => resend(sentTo)}>Wyślij link ponownie</button>
              {resendInfo && <div className={'eg-msg ' + (resendState === 'err' ? 'err' : 'ok')}>{resendInfo}</div>}
              <button className="eg-ghost" onClick={() => { setSentTo(''); setMode('login'); setResendState(''); }}>Wróć do logowania</button>
              <div className="eg-sent-small">Pomyłka w adresie? <button className="eg-link-inline" onClick={() => { setSentTo(''); setMode('signup'); setResendState(''); }}>Załóż konto jeszcze raz</button></div>
            </div>
          ) : (
            <>
              <div className="eg-head">
                <h2 className="eg-title">{mode === 'login' ? 'Zaloguj się' : 'Załóż konto'}</h2>
                <div className="eg-sub">{mode === 'login' ? 'Wpisz e-mail i hasło albo zaloguj się przez Google.' : 'Zajmie Ci to mniej niż minutę. Pełna wersja przez 14 dni za darmo, bez karty.'}</div>
              </div>

              {offer && (
                <div className="eg-offer-banner">
                  <strong>{offer.title}</strong>
                  <span>{offer.text}</span>
                </div>
              )}

              <div className="eg-tabs">
                <button className={'eg-tab' + (mode === 'login' ? ' active' : '')} onClick={() => { setMode('login'); setMsg({ text: '', type: '' }); setNeedConfirm(''); }}>Logowanie</button>
                <button className={'eg-tab' + (mode === 'signup' ? ' active' : '')} onClick={() => { setMode('signup'); setMsg({ text: '', type: '' }); setNeedConfirm(''); }}>Załóż konto</button>
              </div>

              {mode === 'signup' && (
                <div className="eg-role">
                  <label>Zakładam konto jako:</label>
                  <div className="eg-role-opts">
                    {roleBtn('student', 'Uczeń')}
                    {roleBtn('teacher', 'Lektor')}
                  </div>
                </div>
              )}

              <div className="eg-field">
                <label htmlFor="egEmail">E-mail</label>
                <input ref={emailRef} type="email" id="egEmail" autoComplete="email" placeholder="twoj@email.pl"
                  onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
              </div>
              <div className="eg-field">
                <label htmlFor="egPass">Hasło</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input ref={passRef} type={showPass ? 'text' : 'password'} id="egPass"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••" style={{ width: '100%' }}
                    onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
                  <button type="button" aria-label="Pokaż hasło" onClick={() => setShowPass(!showPass)}
                    style={{ position: 'absolute', right: 12, background: 'none', border: 'none', cursor: 'pointer', color: '#9b95a6', padding: 4, display: 'flex' }}>
                    <svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 5c-7 0-10 7-10 7s3 7 10 7 10-7 10-7-3-7-10-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" fill="currentColor" /></svg>
                  </button>
                </div>
                {mode === 'signup' && <div className="eg-hint">Co najmniej 6 znaków.</div>}
              </div>

              {mode === 'signup' && (
                <label className={'eg-news' + (news ? ' on' : '')}>
                  <span className="eg-news-top">
                    <span className="eg-news-ico" aria-hidden="true">🎁</span>
                    <span className="eg-news-title">Bądź na bieżąco ✨</span>
                  </span>
                  <span className="eg-news-row">
                    <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />
                    <span>{NEWS_TEXT} <small>(dobrowolne)</small></span>
                  </span>
                </label>
              )}

              {msg.text && <div className={'eg-msg eg-msg-top ' + msg.type}>{msg.text}</div>}
              {needConfirm && (
                <div className="eg-resend">
                  <button className="eg-link-inline" disabled={resendState === 'busy'} onClick={() => resend(needConfirm)}>Wyślij link potwierdzający ponownie</button>
                  {resendInfo && <div className={'eg-msg ' + (resendState === 'err' ? 'err' : 'ok')}>{resendInfo}</div>}
                </div>
              )}

              <button className="eg-btn" disabled={busy} onClick={submit}>{busy ? 'Chwileczkę…' : (mode === 'login' ? 'Zaloguj się' : 'Załóż konto')}</button>

              {mode === 'login' && (
                <div style={{ textAlign: 'center', marginTop: 12 }}>
                  <a href="#" onClick={forgot} style={{ color: '#6885db', fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}>Nie pamiętasz hasła?</a>
                </div>
              )}

              <div className="eg-divider">lub</div>

              <button className="eg-google" onClick={google}>
                <svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
                Kontynuuj z Google
              </button>
              {/* Podpowiedź dla przeglądarki wbudowanej w aplikację (Facebook, Instagram…) — pojawia się
                  dopiero po kliknięciu „Kontynuuj z Google”, bo tylko Google tam nie działa.
                  Zakładanie konta e-mailem i hasłem działa normalnie, więc strona wygląda zwyczajnie. */}
              {inApp && inAppHelp && (
                <div className="eg-inapp" id="egInApp" style={{ marginTop: 14, marginBottom: 0 }}>
                  <strong>Logowanie przez Google nie działa w aplikacji {inApp.name}</strong>
                  <span>Załóż konto <span style={{ whiteSpace: 'nowrap' }}>e-mailem</span> i hasłem powyżej, to działa od razu. Jeśli wolisz Google, otwórz stronę w {inApp.android ? 'Chrome' : 'Safari albo Chrome'}.</span>
                  <div className="eg-inapp-btns">
                    {inApp.android && <a className="eg-inapp-btn" href={chromeIntent()}>Otwórz w Chrome</a>}
                    <button type="button" className={'eg-inapp-btn' + (inApp.android ? ' alt' : '')} onClick={copyLink}>{copied ? 'Skopiowano!' : 'Skopiuj link'}</button>
                  </div>
                  {!inApp.android && <span className="eg-inapp-small">Możesz też kliknąć trzy kropki w rogu ekranu i wybrać „Otwórz w przeglądarce”.</span>}
                </div>
              )}
              <div style={{ textAlign: 'center', fontSize: 12.5, color: '#9b95a6', marginTop: 10, lineHeight: 1.5 }}>
                Jeśli konto zostało założone przez Google, loguj się zawsze tym przyciskiem — takie konto nie ma osobnego hasła.
              </div>

              <div className="eg-foot">Problem z logowaniem? <a href="mailto:rozialak@gmail.com">Napisz do nas</a></div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

// Treść zgody — zapisuje się razem ze zgodą jako dowód, na co ktoś się zgodził.
const NEWS_TEXT = 'Chcę dostawać od EasyWonders e-maile o nowych materiałach, planach nauki i promocjach. Mogę zrezygnować w każdej chwili.';

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap');
  .eg-news{ display:block; margin:6px 0 16px; padding:14px 16px; background:#fdf9df; border:1.5px dashed #f4c94c; border-radius:16px; cursor:pointer; text-align:left; transition:background .15s, border-color .15s; }
  .eg-news.on{ background:#fbeaf3; border:1.5px solid #ca4490; }
  .eg-news-top{ display:flex; align-items:center; gap:8px; margin-bottom:8px; }
  .eg-news-ico{ font-size:20px; line-height:1; }
  .eg-news-title{ font-family:'Cormorant Garamond',Georgia,serif; font-weight:700; font-size:21px; line-height:1.1; letter-spacing:.01em; color:#ca4490; }
  .eg-news-row{ display:flex; gap:10px; align-items:flex-start; font-size:13px; line-height:1.45; color:var(--eg-ink); }
  .eg-news input{ flex:0 0 auto; width:19px; height:19px; margin-top:1px; accent-color:#ca4490; cursor:pointer; }
  .eg-news small{ color:var(--eg-muted); }
  html.eg-dark .eg-news{ background:#2f2a1c; } html.eg-dark .eg-news.on{ background:#3a2232; }
  .eg-wrap{ --eg-magenta:#ca4490; --eg-violet:#6885db; --eg-gold:#f4c94c; --eg-ink:#2e2a33; --eg-muted:#7d7788; --eg-line:#eceaf2;
    font-family:'Outfit',sans-serif; color:var(--eg-ink); background:#faf9fc; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:32px 24px; }
  .eg-wrap *{ box-sizing:border-box; }

  /* układ: z lewej powitanie, z prawej formularz (na telefonie jedno pod drugim) */
  .eg-shell{ width:100%; max-width:940px; display:grid; grid-template-columns:1fr 1fr; background:#fff; border:1px solid var(--eg-line);
    border-radius:28px; box-shadow:0 18px 50px rgba(46,42,51,.10); overflow:hidden; }

  .eg-hello{ background:#f4eefc; padding:44px 40px; display:flex; flex-direction:column; justify-content:center; border-right:1px solid #e9e0f6; }
  .eg-logo{ font-family:'Outfit',sans-serif; font-weight:700; font-size:30px; letter-spacing:-1px; line-height:1; text-decoration:none; display:inline-block; align-self:flex-start; }
  .eg-logo .e{ color:#ca4490; } .eg-logo .w{ color:#e0a91c; }
  .eg-logo:hover{ opacity:.85; }
  .eg-hello-h{ font-family:'Cormorant Garamond',Georgia,serif; font-weight:600; font-size:40px; line-height:1.1; letter-spacing:0; margin:34px 0 12px; color:var(--eg-ink); }
  .eg-heart{ color:#ff5fa2; }
  .eg-hello-lead{ font-size:16px; line-height:1.6; color:#4e475a; margin:0 0 26px; text-wrap:balance; }
  .eg-hello-list{ list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:16px; }
  .eg-hello-list li{ position:relative; padding-left:24px; }
  .eg-hello-list li::before{ content:''; position:absolute; left:2px; top:.45em; width:10px; height:10px; border-radius:50%; background:var(--eg-magenta); }
  .eg-hello-list strong{ display:block; font-size:15.5px; font-weight:700; color:var(--eg-ink); line-height:1.35; margin-bottom:2px; }
  .eg-hello-list span{ display:block; font-size:14px; line-height:1.5; color:#5d5668; text-wrap:balance; }

  .eg-card{ padding:40px 40px 32px; min-width:0; }
  .eg-head{ margin-bottom:18px; }
  .eg-title{ font-family:'Outfit',sans-serif; font-weight:600; font-size:26px; letter-spacing:-.4px; margin:0 0 4px; color:var(--eg-ink); }
  .eg-sub{ color:var(--eg-muted); font-size:14.5px; }
  .eg-offer-banner{ background:#faf0f6; border:1.5px solid #f0cde1; border-radius:14px; padding:14px 16px; margin-bottom:20px; font-size:13.5px; line-height:1.5; color:var(--eg-ink); }
  .eg-inapp{ background:#f3effc; border:1.5px solid #d9cdf3; border-radius:14px; padding:14px 16px; margin-bottom:20px; font-size:13.5px; line-height:1.5; color:var(--eg-ink); }
  .eg-inapp strong{ display:block; color:#46307e; margin-bottom:3px; font-size:14.5px; }
  .eg-inapp-btns{ display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }
  .eg-inapp-btn{ flex:1 1 130px; text-align:center; font-family:inherit; font-weight:700; font-size:14px; color:#fff !important; background:var(--eg-magenta); border:1.5px solid var(--eg-magenta); border-radius:10px; padding:10px 12px; cursor:pointer; text-decoration:none !important; }
  .eg-inapp-btn.alt{ background:#fff; color:var(--eg-magenta) !important; }
  .eg-inapp-small{ display:block; margin-top:8px; font-size:12.5px; color:#6b6880; }
  .eg-offer-banner strong{ display:block; color:var(--eg-magenta); margin-bottom:3px; font-size:14.5px; }
  .eg-tabs{ display:flex; gap:6px; background:#f4f2f8; border-radius:12px; padding:4px; margin-bottom:22px; }
  .eg-tab{ flex:1; border:none; background:transparent; font-family:inherit; font-weight:700; font-size:14.5px; color:var(--eg-muted); padding:10px; border-radius:9px; cursor:pointer; transition:background .15s, color .15s; }
  .eg-tab.active{ background:#fff; color:var(--eg-magenta); box-shadow:0 2px 8px rgba(46,42,51,.06); }
  .eg-field{ margin-bottom:16px; }
  .eg-field label{ display:block; font-size:13px; font-weight:700; color:var(--eg-muted); margin-bottom:6px; }
  .eg-field input{ width:100%; font-family:inherit; font-size:15px; color:var(--eg-ink); background:#fff; border:1.5px solid var(--eg-line); border-radius:12px; padding:13px 15px; outline:none; transition:border-color .15s; }
  .eg-field input:focus{ border-color:var(--eg-magenta); }
  .eg-hint{ font-size:12.5px; color:var(--eg-muted); margin-top:6px; }
  .eg-btn{ width:100%; font-family:inherit; font-weight:700; font-size:15.5px; color:#fff; background:var(--eg-magenta); border:none; border-radius:12px; padding:14px; cursor:pointer; transition:filter .15s, transform .1s; margin-top:4px; }
  .eg-btn:hover{ filter:brightness(1.06); }
  .eg-btn:active{ transform:translateY(1px); }
  .eg-btn:disabled{ opacity:.6; cursor:default; }
  .eg-ghost{ width:100%; font-family:inherit; font-weight:700; font-size:15px; color:var(--eg-ink); background:#fff; border:1.5px solid var(--eg-line); border-radius:12px; padding:13px; cursor:pointer; margin-top:10px; }
  .eg-ghost:hover{ border-color:#d8d4e0; background:#fafafa; }
  .eg-link-inline{ background:none; border:none; padding:0; font-family:inherit; font-size:inherit; font-weight:700; color:var(--eg-magenta); cursor:pointer; text-decoration:underline; text-underline-offset:2px; }
  .eg-link-inline:disabled{ opacity:.6; cursor:default; }
  .eg-divider{ display:flex; align-items:center; gap:12px; margin:22px 0; color:var(--eg-muted); font-size:13px; }
  .eg-divider::before, .eg-divider::after{ content:''; flex:1; height:1px; background:var(--eg-line); }
  .eg-google{ width:100%; display:flex; align-items:center; justify-content:center; gap:10px; font-family:inherit; font-weight:700; font-size:15px; color:var(--eg-ink); background:#fff; border:1.5px solid var(--eg-line); border-radius:12px; padding:13px; cursor:pointer; transition:border-color .15s, background .15s; }
  .eg-google:hover{ border-color:#d8d4e0; background:#fafafa; }
  .eg-google svg{ width:19px; height:19px; }
  .eg-msg{ margin-top:12px; padding:11px 14px; border-radius:10px; font-size:13.5px; font-weight:600; line-height:1.5; }
  .eg-msg-top{ margin:0 0 14px; }
  .eg-msg.err{ background:#fbeded; color:#c0392b; }
  .eg-msg.ok{ background:#eaf7f0; color:#1e7e50; }
  .eg-resend{ margin:-4px 0 14px; font-size:13.5px; }
  .eg-foot{ text-align:center; margin-top:22px; font-size:12.5px; color:var(--eg-muted); }
  .eg-foot a{ color:var(--eg-magenta); text-decoration:none; font-weight:700; }
  .eg-role{ margin-bottom:16px; }
  .eg-role label{ display:block; font-size:13px; font-weight:700; color:var(--eg-muted); margin-bottom:8px; }
  .eg-role-opts{ display:flex; gap:8px; }
  .eg-role-opts button{ flex:1; font-family:inherit; font-weight:700; font-size:13.5px; color:var(--eg-muted); background:#fff; border:1.5px solid var(--eg-line); border-radius:10px; padding:11px 8px; cursor:pointer; transition:all .15s; }
  .eg-role-opts button.active{ background:#fce4ef; border-color:#f4c4dd; color:var(--eg-magenta); }

  /* ekran po rejestracji: „Sprawdź swoją skrzynkę” */
  .eg-sent{ text-align:center; padding:6px 0; }
  .eg-sent-badge{ display:inline-block; font-size:12px; font-weight:800; letter-spacing:.5px; text-transform:uppercase; color:#1e7e50; background:#eaf7f0; border-radius:999px; padding:5px 12px; }
  .eg-sent-h{ font-family:'Outfit',sans-serif; font-weight:600; font-size:26px; letter-spacing:-.4px; margin:14px 0 10px; color:var(--eg-ink); }
  .eg-sent-p{ font-size:15px; line-height:1.6; color:#4e475a; margin:0 0 6px; }
  .eg-sent-mail{ font-size:16px; font-weight:800; color:var(--eg-magenta); margin:0 0 12px; word-break:break-all; }
  .eg-sent-tip{ text-align:left; background:#fbf8d9; border:1.5px solid #f0e3a0; border-radius:14px; padding:13px 15px; margin:18px 0 18px; font-size:13.5px; line-height:1.5; color:#4e475a; }
  .eg-sent-tip strong{ display:block; color:var(--eg-ink); margin-bottom:2px; }
  .eg-sent-small{ margin-top:16px; font-size:13px; color:var(--eg-muted); }

  /* TRYB CIEMNY — cała strona logowania (tło, powitanie po lewej i formularz po prawej), te same kolory co reszta serwisu */
  html.eg-dark .eg-wrap{ --eg-ink:#e8e6ef; --eg-muted:#a29caf; --eg-line:#363850; background:#1a1b26; }
  html.eg-dark .eg-shell{ background:#24263a; border-color:#363850; box-shadow:0 18px 50px rgba(0,0,0,.35); }
  html.eg-dark .eg-hello{ background:#2b2440; border-right-color:#3a3352; border-bottom-color:#3a3352; }
  html.eg-dark .eg-hello-lead, html.eg-dark .eg-sent-p{ color:#cfc8de; }
  html.eg-dark .eg-hello-list span{ color:#b8b1c8; }
  html.eg-dark main.eg-card{ background:#24263a !important; }
  html.eg-dark .eg-tabs{ background:#1f2030; }
  html.eg-dark .eg-tab.active{ background:#2f3147; color:#f4a8d0; box-shadow:none; }
  html.eg-dark .eg-field input{ background:#1f2030; color:var(--eg-ink); border-color:#3f4468; }
  html.eg-dark .eg-field input::placeholder{ color:#8a84a0; }
  html.eg-dark .eg-field input:focus{ border-color:#e27bb6; }
  html.eg-dark .eg-google, html.eg-dark .eg-ghost{ background:#2f3147; color:var(--eg-ink); border-color:#3f4468; }
  html.eg-dark .eg-google:hover, html.eg-dark .eg-ghost:hover{ background:#363850; border-color:#4a4e6e; }
  html.eg-dark .eg-link-inline, html.eg-dark .eg-foot a{ color:#f4a8d0; }
  html.eg-dark .eg-offer-banner{ background:#3a2232; border-color:#5a3a4f; }
  html.eg-dark .eg-offer-banner strong{ color:#f4a8d0; }
  html.eg-dark .eg-inapp{ background:#2b2440; border-color:#4a3f6e; }
  html.eg-dark .eg-inapp strong{ color:#c3b2ee; }
  html.eg-dark .eg-inapp-btn.alt{ background:transparent; color:#f4a8d0 !important; border-color:#e27bb6; }
  html.eg-dark .eg-inapp-small{ color:#a29caf; }
  html.eg-dark .eg-role-opts button{ background:#1f2030; border-color:#3f4468; }
  html.eg-dark .eg-role-opts button.active{ background:#3a2232; border-color:#6d3a5c; color:#f4a8d0; }
  html.eg-dark .eg-msg.err{ background:#3a2226; color:#f2a5a5; }
  html.eg-dark .eg-msg.ok, html.eg-dark .eg-sent-badge{ background:#1f3a2c; color:#8fdcb3; }
  html.eg-dark .eg-sent-mail{ color:#f4a8d0; }
  html.eg-dark .eg-sent-tip{ background:#2f2a1c; border-color:#5a4d28; color:#e9e2c2; }
  html.eg-dark .eg-news-title{ color:#f07bbd; }

  @media (max-width:820px){
    .eg-wrap{ padding:16px; align-items:flex-start; }
    .eg-shell{ grid-template-columns:1fr; border-radius:22px; }
    .eg-hello{ padding:26px 24px 22px; border-right:none; border-bottom:1px solid #e9e0f6; text-align:center; }
    .eg-logo{ align-self:center; font-size:26px; }
    .eg-hello-h{ font-size:30px; margin:14px 0 6px; }
    .eg-hello-lead{ font-size:14.5px; margin:0; }
    .eg-hello-list{ display:none; }
    .eg-card{ padding:26px 22px 24px; }
    .eg-title{ font-size:23px; }
  }
`;
