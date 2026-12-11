import { en } from './en';

export type TranslationDict = Record<string, string>;

const translationCache: Record<string, TranslationDict> = {
  en,
};

const inFlightLoads = new Map<string, Promise<TranslationDict>>();

const languageLoaders: Record<string, () => Promise<TranslationDict>> = {
  fr: () => import('./fr').then((m) => m.fr),
  es: () => import('./es').then((m) => m.es),
  de: () => import('./de').then((m) => m.de),
  it: () => import('./it').then((m) => m.it),
  nl: () => import('./nl').then((m) => m.nl),
  pl: () => import('./pl').then((m) => m.pl),
  zh: () => import('./zh').then((m) => m.zh),
  ru: () => import('./ru').then((m) => m.ru),
  ro: () => import('./ro').then((m) => m.ro),
  ar: () => import('./ar').then((m) => m.ar),
  ja: () => import('./ja').then((m) => m.ja),
  th: () => import('./th').then((m) => m.th),
  hi: () => import('./hi').then((m) => m.hi),
  ko: () => import('./ko').then((m) => m.ko),
  pt: () => import('./pt').then((m) => m.pt),
};

export const enTranslations: TranslationDict = en;

// Pre-computed O(1) reverse map from lowercased English text -> translation key
export const EN_VALUE_TO_KEY_MAP: Map<string, string> = new Map(
  Object.entries(en).map(([k, v]) => [v.toLowerCase(), k])
);

export function getCachedTranslations(langCode: string): TranslationDict {
  return translationCache[langCode] || en;
}

export function hasLoadedTranslations(langCode: string): boolean {
  return Boolean(translationCache[langCode]);
}

export async function loadLanguageTranslations(langCode: string): Promise<TranslationDict> {
  if (!langCode || langCode === 'en') return en;
  if (translationCache[langCode]) return translationCache[langCode];

  const existing = inFlightLoads.get(langCode);
  if (existing) return existing;

  const loader = languageLoaders[langCode];
  if (!loader) return en;

  const promise = loader()
    .then((dict) => {
      translationCache[langCode] = dict;
      inFlightLoads.delete(langCode);
      return dict;
    })
    .catch(() => {
      inFlightLoads.delete(langCode);
      return en;
    });

  inFlightLoads.set(langCode, promise);
  return promise;
}

// Backwards-compatible reference to currently loaded translation dictionaries
export const allTranslations: Record<string, TranslationDict> = translationCache;

// Category mapping helper
export const CATEGORY_TRANSLATION_MAP: Record<string, string> = {
  'Theme Parks': 'catThemeParks',
  'Theme Park': 'catThemeParks',
  'Water Parks': 'catThemeParks',
  'Museum': 'catMuseums',
  'Museums': 'catMuseums',
  'Arts': 'catArts',
  'Architecture': 'catLandmarks',
  'Architectural': 'catLandmarks',
  'Landmark': 'catLandmarks',
  'Landmarks': 'catLandmarks',
  'Monuments': 'catLandmarks',
  'Observation Deck': 'catObservationDecks',
  'Observation Decks': 'catObservationDecks',
  'Adventure': 'catAdventure',
  'Nature': 'catNature',
  'Park': 'catParks',
  'Parks & Gardens': 'catParks',
  'Show': 'catShows',
  'Shows & Events': 'catShows',
  'Entertainment': 'catShows',
  'Fun': 'catShows',
  'Food': 'catFood',
  'Cruise': 'catCruises',
  'Day Trips': 'catDayTrips',
  'City Tours': 'catCityTours',
  'Tour': 'catCityTours',
  'Card': 'cityPassTitle',
  'Historic Sites': 'catHistorical',
  'History': 'catHistorical',
  'Religious': 'catCultural',
  'Cultural': 'catCultural',
  'Zoos & Aquariums': 'catZoos',
};

// Region mapping helper
export const REGION_TRANSLATION_MAP: Record<string, string> = {
  'Asia': 'regionAsia',
  'Europe': 'regionEurope',
  'Middle East': 'regionMiddleEast',
  'North America': 'regionNorthAmerica',
  'South America': 'regionSouthAmerica',
  'Oceania': 'regionOceania',
  'Africa': 'regionAfrica',
};

// Status mapping helper
export const STATUS_TRANSLATION_MAP: Record<string, string> = {
  'confirmed': 'confirmedStatus',
  'pending': 'pendingStatus',
  'completed': 'completedStatus',
  'cancelled': 'cancelledStatus',
  'rejected': 'rejectedStatus',
};
