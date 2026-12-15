// Prices for parcels going abroad: the zones of the price list, which country belongs to which
// zone, and the prices every location starts with. No React Native code in here, so the server's
// tests can check it against the server's own copy (src/lib/carrierRates.ts). Change both together;
// src/lib/abroadRates.test.ts fails when they differ.

// The columns of the price list, in the order they are printed on it.
export const ABROAD_ZONES = ['europe1', 'europe2', 'norway_switzerland_liechtenstein', 'rest_of_world', 'faroe_islands', 'greenland'] as const
export type AbroadZone = (typeof ABROAD_ZONES)[number]

// One weight class of the abroad price list, in DKK including VAT: one price per zone. The price
// is the same for a pickup point, a home address and a business address.
export type AbroadBracket = { maxWeight: number; prices: Record<AbroadZone, number> }

// "POSTPAKKER UDLAND 2026" (the sheet of 15 Dec 2026). Every location starts with these prices and
// can change them, for all carriers or for one carrier, in Admin → Settings → Location.
export const DEFAULT_ABROAD_RATES: AbroadBracket[] = [
  { maxWeight: 1, prices: { europe1: 214, europe2: 267, norway_switzerland_liechtenstein: 467, rest_of_world: 511, faroe_islands: 484, greenland: 487 } },
  { maxWeight: 2, prices: { europe1: 259, europe2: 298, norway_switzerland_liechtenstein: 510, rest_of_world: 625, faroe_islands: 512, greenland: 590 } },
  { maxWeight: 5, prices: { europe1: 389, europe2: 425, norway_switzerland_liechtenstein: 625, rest_of_world: 783, faroe_islands: 553, greenland: 736 } },
  { maxWeight: 10, prices: { europe1: 503, europe2: 558, norway_switzerland_liechtenstein: 758, rest_of_world: 1149, faroe_islands: 752, greenland: 1154 } },
  { maxWeight: 15, prices: { europe1: 598, europe2: 720, norway_switzerland_liechtenstein: 920, rest_of_world: 1605, faroe_islands: 1000, greenland: 1628 } },
  { maxWeight: 20, prices: { europe1: 773, europe2: 892, norway_switzerland_liechtenstein: 1092, rest_of_world: 2060, faroe_islands: 1147, greenland: 2134 } },
]

// The countries of each zone, as listed under the price list. Every country that is not named
// here is "rest of world".
export const ZONE_COUNTRIES: Record<Exclude<AbroadZone, 'rest_of_world'>, readonly string[]> = {
  europe1: ['BE', 'BG', 'CY', 'EE', 'FI', 'FR', 'IE', 'IT', 'HR', 'LV', 'LT', 'LU', 'MT', 'MC', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'GB', 'SE', 'CZ', 'DE', 'HU', 'AT'],
  europe2: ['AL', 'AD', 'AM', 'AZ', 'BA', 'GE', 'GI', 'GG', 'GR', 'BY', 'IS', 'JE', 'KZ', 'KG', 'MK', 'MD', 'ME', 'RU', 'SM', 'RS', 'TJ', 'TR', 'UA', 'UZ', 'VA'],
  norway_switzerland_liechtenstein: ['NO', 'CH', 'LI'],
  faroe_islands: ['FO'],
  greenland: ['GL'],
}

const ZONE_BY_COUNTRY: Record<string, AbroadZone> = {}
for (const zone of Object.keys(ZONE_COUNTRIES) as (keyof typeof ZONE_COUNTRIES)[]) {
  for (const code of ZONE_COUNTRIES[zone]) ZONE_BY_COUNTRY[code] = zone
}

/** The price list zone a destination country belongs to. */
export function abroadZoneFor(countryCode: string): AbroadZone {
  return ZONE_BY_COUNTRY[countryCode] ?? 'rest_of_world'
}

/** The weight class a parcel of this weight falls in, or undefined when it is heavier than the list goes. */
export function abroadBracketFor(rates: AbroadBracket[], weightKg: number): AbroadBracket | undefined {
  return rates.find((bracket) => weightKg <= bracket.maxWeight)
}

/** The price from this list for a parcel to this country, or undefined when the list has no price for it. */
export function abroadPriceFor(rates: AbroadBracket[], countryCode: string, weightKg: number): number | undefined {
  const price = abroadBracketFor(rates, weightKg)?.prices[abroadZoneFor(countryCode)]
  return typeof price === 'number' && price > 0 ? price : undefined
}

export function cloneAbroadRates(rates: AbroadBracket[]): AbroadBracket[] {
  return rates.map((bracket) => ({ maxWeight: bracket.maxWeight, prices: { ...bracket.prices } }))
}

/** True for a complete abroad price list: at least one weight class, and a number for every zone. */
export function isAbroadRates(value: unknown): value is AbroadBracket[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (bracket) =>
        bracket &&
        typeof bracket.maxWeight === 'number' &&
        bracket.prices !== null &&
        typeof bracket.prices === 'object' &&
        ABROAD_ZONES.every((zone) => typeof bracket.prices[zone] === 'number'),
    )
  )
}
