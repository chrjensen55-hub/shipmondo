import { carrierPercentFor, sharedPriceFor, withCarrierPercent, type CarrierPercent, type PriceChanges } from './priceList'

export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type BoxSize = { length: number; width: number; height: number }

// Pak & Send's own published price list (DKK, incl. VAT) — applied the same regardless of which
// carrier is booked. `maxWeight` is the upper bound (kg) of that weight class.

// "POSTPAKKER DANMARK 2026": Collect (service point) vs Home. Collect has no 35 kg tier ("Ikke muligt").
export type DomesticBracket = { maxWeight: number; service_point: number | null; home: number }
const DOMESTIC_BRACKETS: DomesticBracket[] = [
  { maxWeight: 1, service_point: 89, home: 119 },
  { maxWeight: 5, service_point: 98, home: 149 },
  { maxWeight: 10, service_point: 149, home: 189 },
  { maxWeight: 20, service_point: 198, home: 239 },
  { maxWeight: 35, service_point: null, home: 379 },
]

// "POSTPAKKER UDLAND 2026" (the sheet of 15 Dec 2026): one price per weight class per zone, in DKK
// including VAT. The price is the same for a pickup point, a home address and a business address.
// These are the prices every location starts with. The tablet app keeps its own copy
// (mobile/src/lib/abroadRates.ts) and sends the active location's list with each request, so a
// location that has changed its prices is charged its own. Change both copies together;
// abroadRates.test.ts fails when they differ.
export const INTL_ZONES = ['europe1', 'europe2', 'norway_switzerland_liechtenstein', 'rest_of_world', 'faroe_islands', 'greenland'] as const
export type IntlZone = (typeof INTL_ZONES)[number]
export type IntlBracket = { maxWeight: number; prices: Record<IntlZone, number> }
export const INTERNATIONAL_BRACKETS: IntlBracket[] = [
  { maxWeight: 1, prices: { europe1: 214, europe2: 267, norway_switzerland_liechtenstein: 467, rest_of_world: 511, faroe_islands: 484, greenland: 487 } },
  { maxWeight: 2, prices: { europe1: 259, europe2: 298, norway_switzerland_liechtenstein: 510, rest_of_world: 625, faroe_islands: 512, greenland: 590 } },
  { maxWeight: 5, prices: { europe1: 389, europe2: 425, norway_switzerland_liechtenstein: 625, rest_of_world: 783, faroe_islands: 553, greenland: 736 } },
  { maxWeight: 10, prices: { europe1: 503, europe2: 558, norway_switzerland_liechtenstein: 758, rest_of_world: 1149, faroe_islands: 752, greenland: 1154 } },
  { maxWeight: 15, prices: { europe1: 598, europe2: 720, norway_switzerland_liechtenstein: 920, rest_of_world: 1605, faroe_islands: 1000, greenland: 1628 } },
  { maxWeight: 20, prices: { europe1: 773, europe2: 892, norway_switzerland_liechtenstein: 1092, rest_of_world: 2060, faroe_islands: 1147, greenland: 2134 } },
]

// Country groupings from the price list's own footnote. Norway/Switzerland/Liechtenstein, the
// Faroe Islands and Greenland have their own columns on the sheet. Every other country that is not
// named here is "rest of world".
const EUROPE_1 = new Set(['BE', 'BG', 'CY', 'EE', 'FI', 'FR', 'IE', 'IT', 'HR', 'LV', 'LT', 'LU', 'MT', 'MC', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'GB', 'SE', 'CZ', 'DE', 'HU', 'AT'])
const EUROPE_2 = new Set(['AL', 'AD', 'AM', 'AZ', 'BA', 'GE', 'GI', 'GG', 'GR', 'BY', 'IS', 'JE', 'KZ', 'KG', 'MK', 'MD', 'ME', 'RU', 'SM', 'RS', 'TJ', 'TR', 'UA', 'UZ', 'VA'])
const NORWAY_SWITZERLAND_LIECHTENSTEIN = new Set(['NO', 'CH', 'LI'])

export function intlZoneFor(countryCode: string): IntlZone {
  if (countryCode === 'FO') return 'faroe_islands'
  if (countryCode === 'GL') return 'greenland'
  if (NORWAY_SWITZERLAND_LIECHTENSTEIN.has(countryCode)) return 'norway_switzerland_liechtenstein'
  if (EUROPE_1.has(countryCode)) return 'europe1'
  if (EUROPE_2.has(countryCode)) return 'europe2'
  return 'rest_of_world'
}

export function isDomestic(originCountry: string, destinationCountry: string): boolean {
  return originCountry === destinationCountry
}

// Where a price came from in the price list: the Denmark list or the abroad list (with its zone),
// and the weight class. The review step shows it under the price. `shared` marks a price from the
// one price list every shop uses from app version 1.14.0 (src/lib/priceList.ts); it has no zone.
// `percent` is the carrier's percent on top of the shared list's price, when there is one (app 1.15.0 and later).
export type PriceListMatch = { price: number; area: 'denmark' | 'abroad'; zone?: IntlZone; maxWeight: number; shared?: true; percent?: number }

/**
 * The price list entry for this route/location/weight, or undefined when the list has no price for
 * it (heavier than the heaviest weight class, or a pickup point class that is not offered).
 * `overrideBrackets` and `overrideAbroad` are the active shop location's own Denmark and abroad
 * price lists for the chosen carrier, sent by the native app (each location — e.g. Courier
 * Copenhagen vs. Pak og Send Lyngby — sets its own prices, and a carrier can have a list of its
 * own). They take priority over the defaults in this file, which stay as the fallback when no
 * location list is sent (the web app's own callers, and app versions before 1.13.0 for abroad).
 */
export function priceListMatch(originCountry: string, destinationCountry: string, location: DeliveryLocation, weightKg: number, overrideBrackets?: DomesticBracket[], overrideAbroad?: IntlBracket[]): PriceListMatch | undefined {
  if (isDomestic(originCountry, destinationCountry)) {
    const brackets = overrideBrackets ?? DOMESTIC_BRACKETS
    const bracket = brackets.find((b) => weightKg <= b.maxWeight)
    if (!bracket) return undefined
    // Business (erhverv) parcels go to an address like Home, so they use the Home price.
    const price = location === 'service_point' ? (bracket.service_point ?? undefined) : bracket.home
    return price === undefined ? undefined : { price, area: 'denmark', maxWeight: bracket.maxWeight }
  }
  const zone = intlZoneFor(destinationCountry)
  const bracket = (overrideAbroad ?? INTERNATIONAL_BRACKETS).find((b) => weightKg <= b.maxWeight)
  const price = bracket?.prices[zone]
  // A price of zero is an empty field, never a free parcel.
  return bracket && typeof price === 'number' && price > 0 ? { price, area: 'abroad', zone, maxWeight: bracket.maxWeight } : undefined
}

/** What a quote says about where its price came from: the price list entry, or that the price list has none. */
export function priceListNote(match: PriceListMatch | undefined): { priceList: { area: 'denmark' | 'abroad'; zone?: IntlZone; maxWeight: number; shared?: true; percent?: number } } | { offPriceList: true } {
  if (!match) return { offPriceList: true }
  return { priceList: { area: match.area, ...(match.zone ? { zone: match.zone } : {}), maxWeight: match.maxWeight, ...(match.shared ? { shared: true as const } : {}), ...(match.percent ? { percent: match.percent } : {}) } }
}

// What a price or booking request says about which price list to use.
export type PriceListChoice = {
  originCountry: string
  destinationCountry: string
  deliveryLocation: DeliveryLocation
  priceList?: 'shared'
  // The prices the shop has changed on its tablet, with the shared list (see src/lib/priceList.ts).
  priceChanges?: PriceChanges
  // What each carrier costs more than the shared list's price, in percent (app 1.15.0 and later).
  carrierPercent?: CarrierPercent
  carrierName?: string
  locationRates?: DomesticBracket[]
  locationAbroadRates?: IntlBracket[]
}

/**
 * The price list entry for a request, or undefined when the price list has no price for it.
 *
 * A request with `priceList: 'shared'` (tablet app 1.14.0 and later) is priced from the price list
 * every shop starts with (src/lib/priceList.ts): one price for a pickup point and one for an
 * address. `priceChanges` are the prices the shop has changed on its tablet; they are used instead
 * of the standard prices. The older location lists play no part. The list's price is PostNord's;
 * `carrierPercent` (app 1.15.0 and later) is what each other carrier costs more, and `carrier`
 * says whose price is asked for (the request's own carrier when it is left out). Without
 * `carrierPercent` the price is the same for every carrier, as in 1.14.
 *
 * Every other request (tablets on an app version before 1.14.0, and the website's own wizard) is
 * priced as before: from the location's lists the tablet sent, or the defaults in this file.
 */
export function listedPriceFor(request: PriceListChoice, weightKg: number, carrier?: string): PriceListMatch | undefined {
  if (request.priceList === 'shared') {
    const shared = sharedPriceFor(request.originCountry, request.destinationCountry, request.deliveryLocation, weightKg, request.priceChanges)
    if (!shared) return undefined
    // The list's price is PostNord's. Another carrier costs it plus the percent the shop has set.
    const percent = carrierPercentFor(request.carrierPercent, carrier ?? request.carrierName)
    return { price: withCarrierPercent(shared.price, percent), area: request.destinationCountry === request.originCountry ? 'denmark' : 'abroad', maxWeight: shared.maxWeight, shared: true, ...(percent ? { percent } : {}) }
  }
  return priceListMatch(request.originCountry, request.destinationCountry, request.deliveryLocation, weightKg, request.locationRates, request.locationAbroadRates)
}

/** Pak & Send's real price (DKK) for this route/location/weight, or undefined when the price list has none. See priceListMatch. */
export function rateForWeight(originCountry: string, destinationCountry: string, location: DeliveryLocation, weightKg: number, overrideBrackets?: DomesticBracket[], overrideAbroad?: IntlBracket[]): number | undefined {
  return priceListMatch(originCountry, destinationCountry, location, weightKg, overrideBrackets, overrideAbroad)?.price
}

function uniqueSorted(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b)
}

/**
 * Weight-class options for the wizard's Parcel step. The Parcel step runs before the recipient's
 * address is known, so this shows the merged set of both the domestic and international weight
 * classes for the chosen delivery location — `rateForWeight` resolves the real price for the
 * actual route once the destination is known, regardless of which of these was picked.
 */
export function weightBrackets(location: DeliveryLocation): number[] {
  const domestic = DOMESTIC_BRACKETS.filter((b) => location !== 'service_point' || b.service_point !== null).map((b) => b.maxWeight)
  const intl = INTERNATIONAL_BRACKETS.map((b) => b.maxWeight)
  return uniqueSorted([...domestic, ...intl])
}

export function maxWeightFor(location: DeliveryLocation): number | undefined {
  const brackets = weightBrackets(location)
  return brackets[brackets.length - 1]
}

// The suggested box of a weight class must not weigh more by volume (length × width × height / 5000)
// than the class itself, or the parcel is charged in the next class up. That happened to the 2 kg
// class until 15 Dec 2026: its box was the 3 kg one (2.6 kg by volume), so it cost the 5 kg price.
const BOX_SIZES: (BoxSize & { upTo: number })[] = [
  { upTo: 0.5, length: 25, width: 18, height: 5 },
  { upTo: 1, length: 30, width: 20, height: 8 },
  { upTo: 2, length: 32, width: 25, height: 12 },
  { upTo: 3, length: 35, width: 25, height: 15 },
  { upTo: 5, length: 40, width: 30, height: 20 },
  { upTo: 10, length: 45, width: 35, height: 25 },
  { upTo: 20, length: 50, width: 40, height: 30 },
  { upTo: 35, length: 60, width: 45, height: 35 },
]

/** Reasonable default parcel dimensions for a weight bracket — the price list prices by weight class, not exact size. */
export function boxSizeFor(maxWeight: number): BoxSize {
  const match = BOX_SIZES.find((b) => maxWeight <= b.upTo) ?? BOX_SIZES[BOX_SIZES.length - 1]
  return { length: match.length, width: match.width, height: match.height }
}
