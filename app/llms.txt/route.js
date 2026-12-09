// /llms.txt — krótka "ściągawka" o EasyWonders dla asystentów AI (ChatGPT, Claude, Perplexity, Gemini).
// Standard llmstxt.org: zwykły tekst w Markdownie z opisem serwisu i linkami do najważniejszych stron.
// Lista artykułów i ćwiczeń buduje się sama z bazy (nowe treści dopisują się automatycznie).
import { SUPA_URL, SUPA_KEY } from '../../lib/supabase';
import { SITE } from '../../lib/site';

export const revalidate = 3600; // odświeżanie co godzinę

const CAT_LABEL = {
  gramatyka: 'Gramatyka', slownictwo: 'Słownictwo', reading: 'Czytanki (reading)',
  listening: 'Słuchanie (listening)', speaking: 'Konwersacje (speaking)', kultura: 'Wiedza o krajach anglojęzycznych',
};
const CAT_ORDER = ['gramatyka', 'slownictwo', 'reading', 'listening', 'speaking', 'kultura'];
const ART_LABEL = { gramatyka: 'Gramatyka', slownictwo: 'Słownictwo', porady: 'Porady', inne: 'Inne' };

async function rest(path) {
  const res = await fetch(`${SUPA_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` },
    next: { revalidate: 3600 },
  });
  if (!res.ok) return [];
  return res.json();
}

// jedna linijka opisu: bez znaków nowej linii, przycięta na granicy słowa
function line(s, max) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > 60 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, '') + '…';
}

export async function GET() {
  const [games, matura, articles] = await Promise.all([
    rest('games?select=slug,title,level,category,learn_text,description,sort_order&published=eq.true&matura=not.is.true&order=sort_order.asc'),
    rest('games?select=slug,title,matura_level,matura_section,learn_text,description,exercise_no&published=eq.true&matura=eq.true&order=exercise_no.asc'),
    rest('articles?select=slug,title,excerpt,category,level&published=eq.true&order=sort_order.desc'),
  ]);

  const out = [];
  out.push('# EasyWonders');
  out.push('');
  out.push('> EasyWonders (easywonders.pl) to polska platforma z interaktywnymi ćwiczeniami do nauki języka angielskiego online, na poziomach od A1 do C1. Uczniowie od razu widzą wynik i wyjaśnienie każdej odpowiedzi. Do ćwiczeń są darmowe artykuły z wyjaśnieniami gramatyki i słownictwa po polsku. Serwis prowadzi szkoła językowa EasyGo English (easygo-english.pl).');
  out.push('');
  out.push(`Liczba ćwiczeń: ${games.length + matura.length} (w tym ${matura.length} zadań maturalnych). Liczba artykułów: ${articles.length}. Część ćwiczeń jest darmowa, pełny dostęp daje subskrypcja dla uczniów albo konto dla lektorów (z zadawaniem prac domowych i śledzeniem postępów uczniów). Materiały przydają się do samodzielnej nauki, przygotowania do matury i egzaminu ósmoklasisty oraz na lekcjach z lektorem.`);
  out.push('');
  out.push('## Najważniejsze strony');
  out.push('');
  out.push(`- [Katalog ćwiczeń](${SITE}/): wszystkie ćwiczenia z filtrami poziomu (A1–C1) i rodzaju (gramatyka, słownictwo, czytanki, słuchanie, konwersacje)`);
  out.push(`- [Nauka – artykuły](${SITE}/nauka): wyjaśnienia gramatyki i słownictwa po polsku, z przykładami i tabelami`);
  out.push(`- [Mój plan nauki](${SITE}/plan): gotowe plany nauki lekcja po lekcji na poziomach od A1 do C1 (teoria z bloga, potem ćwiczenia od łatwiejszych do trudniejszych, z odhaczaniem postępów); plany rosną razem z nowymi materiałami i mają lekcje sezonowe`);
  out.push(`- [Oferta](${SITE}/oferta): subskrypcja dla uczniów i konta dla lektorów (prace domowe, postępy uczniów)`);
  if (matura.length) out.push(`- [Matura z angielskiego](${SITE}/matura): ćwiczenia wzorowane na arkuszach maturalnych (Listening, Reading, Use of English, Writing, matura ustna) na poziomie podstawowym i rozszerzonym, z poleceniami jak na maturze`);
  out.push(`- [Opinie](${SITE}/opinie): opinie użytkowników`);
  out.push('');

  // Krótkie odpowiedzi na typowe pytania — asystenci AI chętnie je cytują.
  // UWAGA: ceny są wpisane na sztywno; przy zmianie cennika na /oferta zmienić też tutaj.
  out.push('## Najczęstsze pytania');
  out.push('');
  out.push('- **Dla kogo jest EasyWonders?** Dla osób, które uczą się angielskiego samodzielnie (od A1 do C1), dla uczniów przygotowujących się do matury i egzaminu ósmoklasisty oraz dla lektorów i szkół, które chcą zadawać uczniom ćwiczenia online i śledzić ich postępy.');
  out.push('- **W jakim języku są wyjaśnienia?** Po polsku. Na niższych poziomach (A1–B1) polecenia i wyjaśnienia są po polsku i po angielsku, na wyższych (B2–C1) głównie po angielsku. Artykuły z teorią są po polsku.');
  out.push(`- **Jakie są rodzaje ćwiczeń?** Gramatyka i słownictwo z wyjaśnieniem każdej odpowiedzi, quizy, czytanki, słuchanki z nagraniami, ćwiczenia z mówienia oraz zadania maturalne (podstawa i rozszerzenie: Listening, Reading, Use of English, Writing, matura ustna).`);
  out.push(`- **Od czego zacząć?** Od planu nauki (${SITE}/plan): wybierasz poziom, a plan prowadzi lekcja po lekcji – najpierw krótka teoria na blogu, potem ćwiczenia od łatwiejszych do trudniejszych.`);
  out.push(`- **Ile to kosztuje?** Część ćwiczeń i wszystkie artykuły są darmowe. Pełny dostęp daje subskrypcja: konto indywidualne 39 zł miesięcznie, konto lektora od 99 zł miesięcznie za 5 miejsc dla uczniów (uczniowie nic nie płacą). Przy płatności rocznej jest 15% taniej. Aktualny cennik: ${SITE}/oferta.`);
  out.push('- **Czy można wypróbować za darmo?** Tak. Po założeniu konta przez 14 dni masz pełną wersję za darmo, bez podawania karty. Jeśli nie wybierzesz subskrypcji, konto samo wraca do wersji darmowej, bez żadnych opłat. Subskrypcję można anulować w każdej chwili.');
  out.push('- **Czy działa na telefonie?** Tak, ćwiczenia, artykuły i plany nauki działają w przeglądarce na telefonie, tablecie i komputerze. Nie trzeba instalować aplikacji.');
  out.push('- **Kto prowadzi EasyWonders?** Szkoła językowa EasyGo English (easygo-english.pl) z Warszawy. Ćwiczenia przygotowują lektorzy angielskiego.');
  out.push('');

  if (articles.length) {
    out.push('## Artykuły (wyjaśnienia po polsku)');
    out.push('');
    for (const a of articles) {
      const meta = [ART_LABEL[a.category] || '', a.level || ''].filter(Boolean).join(', ');
      out.push(`- [${line(a.title, 120)}](${SITE}/nauka/${encodeURIComponent(a.slug)})${meta ? ' (' + meta + ')' : ''}: ${line(a.excerpt, 220)}`);
    }
    out.push('');
  }

  if (matura.length) {
    const SEC = { listening: 'Listening', reading: 'Reading', use: 'Use of English', writing: 'Writing', speaking: 'matura ustna' };
    out.push('## Matura z angielskiego');
    out.push('');
    for (const x of matura) {
      const meta = [x.matura_level === 'ext' ? 'poziom rozszerzony' : 'poziom podstawowy', SEC[x.matura_section] || ''].filter(Boolean).join(', ');
      const opis = line(x.learn_text || x.description, 200);
      out.push(`- [${line(x.title, 120)}](${SITE}/matura/${encodeURIComponent(x.slug)}) (${meta})${opis ? ': ' + opis : ''}`);
    }
    out.push('');
  }

  const groups = [...CAT_ORDER, 'inne'].map((cat) => ({
    cat,
    label: cat === 'inne' ? 'Inne ćwiczenia' : CAT_LABEL[cat],
    items: games.filter((g) => (CAT_ORDER.includes(g.category) ? g.category : 'inne') === cat),
  })).filter((g) => g.items.length);

  for (const g of groups) {
    out.push(`## Ćwiczenia: ${g.label}`);
    out.push('');
    for (const x of g.items) {
      const opis = line(x.learn_text || x.description, 200);
      out.push(`- [${line(x.title, 120)}](${SITE}/cwiczenie/${encodeURIComponent(x.slug)})${x.level ? ' (' + x.level + ')' : ''}${opis ? ': ' + opis : ''}`);
    }
    out.push('');
  }

  return new Response(out.join('\n'), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
