// ---------------------------------------------------------------------------
// Route + navigation registry. One place that lists the site's main pages,
// their URL slug and the dictionary key used for their nav label. The header
// menu and the per-locale page generation both read from here.
// ---------------------------------------------------------------------------

/** Main pages. `slug: ''` is the home page (served at the locale root). */
export const PAGES = [
  { slug: '', navKey: 'nav.home' },
  { slug: 'solutions', navKey: 'nav.solutions' },
  { slug: 'cases', navKey: 'nav.cases' },
  { slug: 'hardware', navKey: 'nav.hardware' },
  { slug: 'software', navKey: 'nav.software' },
  { slug: 'saas', navKey: 'nav.saas' },
  { slug: 'support', navKey: 'nav.support' },
  { slug: 'news', navKey: 'nav.news' },
  { slug: 'about', navKey: 'nav.about' },
  { slug: 'contact', navKey: 'nav.contact' },
  { slug: 'privacy', navKey: 'privacy.title' },
  { slug: 'air-compressor-ai', navKey: 'home.newTitle' },
  { slug: 'ai-workforce', navKey: 'home.newTitle' },
  { slug: 'energy-monitoring', navKey: 'home.newTitle' },
  { slug: 'cbam', navKey: 'home.newTitle' },
];

/** The top navigation bar (order shown left-to-right). */
export const NAV = [
  {
    slug: 'solutions',
    navKey: 'nav.solutions',
    children: [
      { slug: 'solutions', navKey: 'nav.solutions' },
      { slug: 'cases', navKey: 'nav.cases' },
    ],
  },
  { slug: 'hardware', navKey: 'nav.hardware' },
  { slug: 'software', navKey: 'nav.software' },
  { slug: 'ai-workforce', navKey: 'nav.aiWorkforce' },
  { slug: 'support', navKey: 'nav.support' },
  { slug: 'news', navKey: 'nav.news' },
  { slug: 'about', navKey: 'nav.about' },
  { slug: 'contact', navKey: 'nav.contact' },
];
