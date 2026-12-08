/* Konto w górnym pasku bloga (/nauka) i planu nauki (/plan) — ten sam zestaw co na stronie głównej:
   gość widzi „Zaloguj się”, zalogowany „Moje konto” (lektor także „Panel lektora”) i „Wyloguj”.
   Na komputerze linki stoją w pasku obok „Oferty”, na telefonie w wysuwanym menu nad przełącznikiem motywu.
   Wymaga wcześniej wczytanego supabase-js. Plik wspólny — zmiany tu działają na obu stronach. */
(function(){
  if(!window.supabase) return;
  var sb;
  try{
    sb = window.supabase.createClient('https://svjrdyxwqznbzxqeytdn.supabase.co', 'sb_publishable_TNCq1UAMAvLO0Z5Mt8QOig_OvsxhhyJ');
  }catch(e){ return; }

  var css = ''
    + '.nav-acc{ display:flex; align-items:center; gap:16px; margin-right:12px; }'
    + '.nav-links .nav-acc a{ background:none !important; color:var(--muted) !important; padding:4px 0 !important; border-radius:0 !important;'
    + '  font-family:Outfit,sans-serif; font-size:14px; font-weight:600; text-decoration:none; white-space:nowrap; transform:none !important; }'
    + '.nav-links .nav-acc a:hover{ color:var(--magenta) !important; }'
    + '.nav-links .nav-acc a.acc-login{ color:var(--magenta) !important; font-weight:700; }'
    + '.m-acc{ display:flex; flex-direction:column; gap:2px; border-top:1px solid var(--line); padding-top:12px; margin-top:4px; }'
    + '.m-acc .m-acc-mail{ font-size:12.5px; color:var(--muted); padding:0 14px 4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }'
    + '.m-acc a{ display:block; text-decoration:none; padding:10px 14px; border-radius:12px; font-family:Outfit,sans-serif; font-size:15.5px; font-weight:700; color:var(--ink); }'
    + '.m-acc a:hover{ background:var(--soft); }'
    + '.m-acc a.acc-login{ color:var(--magenta); }'
    + '.m-acc a.acc-out{ color:var(--muted); font-weight:600; }';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }

  function logout(e){
    e.preventDefault();
    sb.auth.signOut().then(function(){ location.reload(); }, function(){ location.reload(); });
  }

  function render(session, role){
    var desk, mob;
    if(!session){
      desk = '<a class="acc-login" href="/logowanie">Zaloguj się</a>';
      mob  = '<a class="acc-login" href="/logowanie">Zaloguj się</a>';
    } else {
      var teacher = role === 'teacher';
      desk = (teacher ? '<a href="/panel-lektora">Panel lektora</a>' : '')
           + '<a href="/konto">Moje konto</a>'
           + '<a href="#" data-ew-logout>Wyloguj</a>';
      mob  = '<div class="m-acc-mail">' + esc(session.user && session.user.email) + '</div>'
           + (teacher ? '<a href="/panel-lektora">Panel lektora</a>' : '')
           + '<a href="/konto">Moje konto</a>'
           + '<a href="#" class="acc-out" data-ew-logout>Wyloguj</a>';
    }

    var links = document.querySelector('.nav .nav-links');
    if(links){
      var d = document.getElementById('ewNavAcc');
      if(!d){ d = document.createElement('span'); d.id = 'ewNavAcc'; d.className = 'nav-acc'; links.insertBefore(d, links.firstChild); }
      d.innerHTML = desk;
    }
    var menu = document.getElementById('mobileMenu');
    if(menu){
      var m = document.getElementById('ewMAcc');
      if(!m){
        m = document.createElement('div'); m.id = 'ewMAcc'; m.className = 'm-acc';
        var theme = menu.querySelector('.m-theme');
        if(theme) menu.insertBefore(m, theme); else menu.appendChild(m);
      }
      m.innerHTML = mob;
    }
    document.querySelectorAll('[data-ew-logout]').forEach(function(a){ a.addEventListener('click', logout); });
  }

  sb.auth.getSession().then(function(r){
    var s = r && r.data ? r.data.session : null;
    if(!s){ render(null); return; }
    sb.from('profiles').select('role').eq('id', s.user.id).maybeSingle()
      .then(function(p){ render(s, p && p.data ? p.data.role : null); }, function(){ render(s, null); });
  }, function(){ render(null); });
})();
