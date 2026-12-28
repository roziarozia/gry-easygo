/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // Token PostHoga z Vercela, wstawiany przy buildzie do kodu klienta (app/PostHogInit.js)
  env: { POSTHOG_PROJECT_TOKEN: process.env.POSTHOG_PROJECT_TOKEN || '' },
  // PostHog przez własną domenę (easywonders.pl/ingest), żeby blokery reklam nie ucinały analityki.
  // Zgoda na cookies działa bez zmian: bez niej PostHog nadal nic nie wysyła.
  async rewrites() {
    return [
      // Biblioteka Supabase (logowanie, konto, ćwiczenia) przez naszą domenę, w stałej wersji.
      // Gdy przeglądarka albo rozszerzenie blokuje cdn.jsdelivr.net, strona i tak działa.
      { source: '/js/supabase.js', destination: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js' },
      { source: '/ingest/static/:path*', destination: 'https://eu-assets.i.posthog.com/static/:path*' },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
    ];
  },
  // ukośnik na końcu adresu dalej przekierowuje na wersję bez niego (jak dotąd), z wyjątkiem /ingest
  async redirects() {
    return [{ source: '/:path((?!ingest(?:/|$)).+)/', destination: '/:path', permanent: true }];
  },
  // adresy PostHoga kończą się ukośnikiem (np. /e/) - bez tego Next przekierowywałby je i gubił dane
  skipTrailingSlashRedirect: true,
};
module.exports = nextConfig;
