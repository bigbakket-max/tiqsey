import { GEOGRAPHY_DATA } from '../data/geographyData';
import { POPULAR_ATTRACTIONS, deduplicateAttractions } from '../data/mockData';

export interface LocationSyncRecord {
  region?: string;
  city?: string;
  attractionId?: string;
}

export interface SyncedGeographyCatalog {
  regions: string[];
  allDestinations: string[];
  getDestinationsForRegion: (region: string) => string[];
  resolveRegionForRecord: (record: LocationSyncRecord) => string;
  doesDestinationMatchRegion: (destination: string, region: string) => boolean;
}

const BASE_CITY_TO_REGION: Record<string, string> = {
  bali: 'Asia',
  ubud: 'Asia',
  denpasar: 'Asia',
  seminyak: 'Asia',
  kuta: 'Asia',
  phuket: 'Asia',
  zurich: 'Europe',
  geneva: 'Europe',
  interlaken: 'Europe',
  lucerne: 'Europe',
  usa: 'Other',
  doha: 'Middle East',
  riyadh: 'Middle East',
  jeddah: 'Middle East',
  muscat: 'Middle East',
  manama: 'Middle East',
  'kuwait city': 'Middle East',
  beirut: 'Middle East',
};

const GEOGRAPHY_CITY_TO_REGION: Record<string, string> = (() => {
  const map: Record<string, string> = { ...BASE_CITY_TO_REGION };
  for (const [regionName, subRegions] of Object.entries(GEOGRAPHY_DATA)) {
    for (const countries of Object.values(subRegions)) {
      for (const [countryName, states] of Object.entries(countries)) {
        const countryKey = countryName.trim().toLowerCase();
        if (countryKey && !map[countryKey]) {
          map[countryKey] = regionName;
        }
        for (const [stateName, cityList] of Object.entries(states)) {
          const stateKey = stateName.trim().toLowerCase();
          if (stateKey && !map[stateKey]) {
            map[stateKey] = regionName;
          }
          for (const cityName of cityList) {
            const cityKey = cityName.trim().toLowerCase();
            if (cityKey) {
              map[cityKey] = regionName;
            }
          }
        }
      }
    }
  }
  return map;
})();

/**
 * Builds a unified Regions + Destinations catalog synchronized across:
 * 1) Frontend/backend attractions catalog (`POPULAR_ATTRACTIONS` synced via `/api/inventory/attractions` & Supabase)
 * 2) Tiqsey Geography hierarchy (`GEOGRAPHY_DATA`)
 * 3) Any extra caller-supplied records (e.g. live bookings or scoped attraction subsets)
 */
export function buildSyncedGeographyCatalog(
  extraRecords: LocationSyncRecord[] = [],
  options?: { baseAttractions?: LocationSyncRecord[] }
): SyncedGeographyCatalog {
  const attractions = options?.baseAttractions ?? deduplicateAttractions(POPULAR_ATTRACTIONS);

  const attractionRegionById: Record<string, string> = {};
  const cityToRegionsMap = new Map<string, Set<string>>();
  const canonicalCityNames = new Map<string, string>();
  const canonicalRegionNames = new Map<string, string>();
  const orderedRegions: string[] = [];

  const registerRegion = (rawRegion?: string): string => {
    const trimmed = String(rawRegion || '').trim();
    if (!trimmed) return '';
    const key = trimmed.toLowerCase();
    if (!canonicalRegionNames.has(key)) {
      canonicalRegionNames.set(key, trimmed);
      orderedRegions.push(trimmed);
    }
    return canonicalRegionNames.get(key) || trimmed;
  };

  const registerCityRegion = (rawCity?: string, rawRegion?: string) => {
    const cityTrimmed = String(rawCity || '').trim();
    if (!cityTrimmed) return;
    const cityKey = cityTrimmed.toLowerCase();
    if (!canonicalCityNames.has(cityKey)) {
      canonicalCityNames.set(cityKey, cityTrimmed);
    }
    const resolvedRegion = registerRegion(rawRegion);
    if (resolvedRegion) {
      if (!cityToRegionsMap.has(cityKey)) {
        cityToRegionsMap.set(cityKey, new Set());
      }
      cityToRegionsMap.get(cityKey)!.add(resolvedRegion);
    }
  };

  // 1. Seed from synced frontend/backend attractions catalog (preserves storefront region order: Europe, The Americas, Asia, Oceania, Other, ...)
  for (const attr of attractions) {
    const attrReg = String(attr.region || '').trim();
    const attrCity = String(attr.city || '').trim();
    const attrRecord = attr as { id?: string; attractionId?: string };
    const attrId = String(attrRecord.id || attrRecord.attractionId || '').trim();
    const fallbackReg = attrCity ? GEOGRAPHY_CITY_TO_REGION[attrCity.toLowerCase()] || '' : '';
    const finalReg = attrReg || fallbackReg;

    if (attrId && finalReg) {
      attractionRegionById[attrId] = registerRegion(finalReg);
    }
    if (attrCity) {
      registerCityRegion(attrCity, finalReg);
    } else if (finalReg) {
      registerRegion(finalReg);
    }
  }

  // 2. Merge extra records (e.g. backend bookings)
  for (const rec of extraRecords) {
    const recRegion = String(rec.region || '').trim();
    const recCity = String(rec.city || '').trim();
    const recAttrId = String(rec.attractionId || '').trim();
    const resolvedFromId = recAttrId ? attractionRegionById[recAttrId] || '' : '';
    const resolvedFromGeo = recCity ? GEOGRAPHY_CITY_TO_REGION[recCity.toLowerCase()] || '' : '';
    const finalReg =
      (recRegion && recRegion !== 'Other' ? recRegion : '') ||
      resolvedFromId ||
      recRegion ||
      resolvedFromGeo;

    if (recCity) {
      registerCityRegion(recCity, finalReg);
    } else if (finalReg) {
      registerRegion(finalReg);
    }
  }

  const resolveRegionForRecord = (record: LocationSyncRecord): string => {
    const explicitRegion = String(record.region || '').trim();
    if (explicitRegion && explicitRegion !== 'Other') {
      return canonicalRegionNames.get(explicitRegion.toLowerCase()) || explicitRegion;
    }
    const attrId = String(record.attractionId || '').trim();
    if (attrId && attractionRegionById[attrId]) {
      return attractionRegionById[attrId];
    }
    if (explicitRegion) {
      return canonicalRegionNames.get(explicitRegion.toLowerCase()) || explicitRegion;
    }
    const cityKey = String(record.city || '').trim().toLowerCase();
    if (cityKey) {
      const mapped = cityToRegionsMap.get(cityKey);
      if (mapped && mapped.size > 0) {
        return Array.from(mapped)[0];
      }
      if (GEOGRAPHY_CITY_TO_REGION[cityKey]) {
        return GEOGRAPHY_CITY_TO_REGION[cityKey];
      }
    }
    return '';
  };

  const doesDestinationMatchRegion = (destination: string, region: string): boolean => {
    const regKey = region.trim().toLowerCase();
    if (!regKey || regKey === 'all') return true;
    const cityKey = destination.trim().toLowerCase();
    if (!cityKey || cityKey === 'all') return true;

    const mapped = cityToRegionsMap.get(cityKey);
    if (mapped) {
      for (const r of mapped) {
        if (r.toLowerCase() === regKey) return true;
      }
    }
    const geoFallback = GEOGRAPHY_CITY_TO_REGION[cityKey];
    return Boolean(geoFallback && geoFallback.toLowerCase() === regKey);
  };

  const allDestinations = Array.from(canonicalCityNames.values()).sort((a, b) =>
    a.localeCompare(b)
  );

  const getDestinationsForRegion = (region: string): string[] => {
    const trimmed = String(region || '').trim();
    if (!trimmed || trimmed === 'All') {
      return ['All', ...allDestinations];
    }
    const filtered = allDestinations.filter((city) =>
      doesDestinationMatchRegion(city, trimmed)
    );
    return ['All', ...filtered];
  };

  return {
    regions: ['All', ...orderedRegions],
    allDestinations: ['All', ...allDestinations],
    getDestinationsForRegion,
    resolveRegionForRecord,
    doesDestinationMatchRegion,
  };
}
