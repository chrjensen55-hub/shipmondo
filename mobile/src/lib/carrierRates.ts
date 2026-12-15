// Ported from the web app's src/lib/carrierRates.ts — only the client-side UX defaults (weight
// bracket choices, a reasonable box size per bracket). Actual pricing is computed server-side by
// /api/quotes; this app never prices anything itself.
import { DEFAULT_ABROAD_RATES } from './abroadRates'

export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type BoxSize = { length: number; width: number; height: number }

// Fallback domestic brackets, used before the active shop location's own rates have loaded.
// Matches Courier Copenhagen's defaults — see src/lib/locations.ts.
const DEFAULT_DOMESTIC_BRACKETS: DomesticBracket[] = [{ maxWeight: 1, service_point: 89 }, { maxWeight: 5, service_point: 98 }, { maxWeight: 10, service_point: 149 }, { maxWeight: 20, service_point: 198 }, { maxWeight: 35, service_point: null }]

export type DomesticBracket = { maxWeight: number; service_point: number | null }
// Only the weight classes of an abroad price list matter here, not its prices.
export type AbroadWeightClass = { maxWeight: number }

// `domesticBrackets` and `abroadBrackets` are the active shop location's own price lists for the
// chosen carrier (see src/lib/locations.ts) — different locations can offer different weight
// classes, so the bracket set shown to the customer always reflects whichever location this tablet
// is currently set to. The weight is chosen before the recipient's country, so the picker shows the
// weight classes of both lists; the price is worked out from the right list once the country is
// known, and is first shown on the review step.
export function weightBrackets(location: DeliveryLocation, domesticBrackets: DomesticBracket[] = DEFAULT_DOMESTIC_BRACKETS, abroadBrackets: AbroadWeightClass[] = DEFAULT_ABROAD_RATES): number[] {
  const domestic = domesticBrackets.filter((b) => location !== 'service_point' || b.service_point !== null).map((b) => b.maxWeight)
  const abroad = abroadBrackets.map((b) => b.maxWeight)
  return [...new Set([...domestic, ...abroad])].sort((a, b) => a - b)
}

// The suggested box of a weight class must not weigh more by volume (length × width × height / 5000)
// than the class itself, or the server charges the parcel in the next class up. That happened to
// the 2 kg class until version 1.13.0: its box was the 3 kg one (2.6 kg by volume), so a 2 kg
// parcel cost the 5 kg price. Same table as the web app's src/lib/carrierRates.ts.
const BOX_SIZES: (BoxSize & { upTo: number })[] = [
  { upTo: 1, length: 30, width: 20, height: 8 },
  { upTo: 2, length: 32, width: 25, height: 12 },
  { upTo: 3, length: 35, width: 25, height: 15 },
  { upTo: 5, length: 40, width: 30, height: 20 },
  { upTo: 10, length: 45, width: 35, height: 25 },
  { upTo: 20, length: 50, width: 40, height: 30 },
  { upTo: 35, length: 60, width: 45, height: 35 },
]

export function boxSizeFor(maxWeight: number): BoxSize {
  const match = BOX_SIZES.find((b) => maxWeight <= b.upTo) ?? BOX_SIZES[BOX_SIZES.length - 1]
  return { length: match.length, width: match.width, height: match.height }
}
