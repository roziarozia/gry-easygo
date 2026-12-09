import { DEFAULT_OG } from '../../lib/site';

// Tytuł i opis strony oferty dla Google (page.js jest komponentem klienta, więc metadane są tutaj).
const OPIS = 'Subskrypcja indywidualna i konto lektora z miejscami dla uczniów. Ponad 700 interaktywnych ćwiczeń z angielskiego od A1 do C1. 14 dni za darmo, bez podawania karty.';

export const metadata = {
  title: 'Cennik i subskrypcje – 14 dni za darmo',
  description: OPIS,
  alternates: { canonical: '/oferta' },
  openGraph: { ...DEFAULT_OG, title: 'Cennik i subskrypcje – EasyWonders', description: OPIS, url: '/oferta' },
};

// Pytania i odpowiedzi z sekcji „Najczęstsze pytania” na stronie oferty, w formacie dla wyszukiwarek i asystentów AI
// (schema.org FAQPage). Na stronie nic się nie zmienia wizualnie. Treść musi być taka sama jak widoczna na stronie —
// przy zmianie FAQ na /oferta zmienić też tutaj.
const FAQ = [
  ['Czy muszę podawać kartę, żeby zacząć?',
    'Nie. Przez 14 dni korzystasz z pełnej wersji za darmo, bez podawania karty. Płacisz dopiero wtedy, gdy zdecydujesz się zostać.'],
  ['Co się stanie po 14 dniach?',
    'Trzy dni przed końcem wyślemy Ci przypomnienie e-mailem. Jeśli nie wykupisz subskrypcji, nic nie zostanie pobrane – konto przejdzie na wersję darmową, a Twoje wyniki i lista zrobionych ćwiczeń zostaną.'],
  ['Czy mogę zrezygnować w każdej chwili?',
    'Tak. Subskrypcję anulujesz w ustawieniach konta, a dostęp zostaje do końca opłaconego okresu.'],
  ['Czy moi uczniowie też muszą płacić?',
    'Nie. Lektor wykupuje miejsca dla uczniów, a uczeń dostaje pełny dostęp z zaproszenia e-mailem.'],
  ['Czym są plany nauki?',
    'To gotowa ścieżka przez cały poziom. Wybierasz swój poziom (od A1 do C1) i idziesz lekcja po lekcji: najpierw krótka teoria z bloga, potem ćwiczenia od łatwiejszych do trudniejszych. Zrobione kroki odhaczają się same, a przycisk „Kontynuuj” zabiera Cię tam, gdzie skończyłeś. Plany rosną razem ze stroną: każde nowe ćwiczenie trafia do właściwej lekcji ze znaczkiem „Nowe”, a w odpowiednim czasie roku dochodzą lekcje sezonowe, na przykład świąteczne. Plany są częścią subskrypcji i 14 dni próbnych.'],
  ['Czym różni się subskrypcja miesięczna od rocznej?',
    'Zakres jest taki sam. Płacąc za rok z góry, oszczędzasz 15%.'],
];

const FAQ_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(([q, a]) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  })),
};

export default function OfertaLayout({ children }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      {children}
    </>
  );
}
