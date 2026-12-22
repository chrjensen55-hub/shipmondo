// What a shop location is made of, and the rules for reading it. No React Native code in here, so
// the server's tests can check it too (src/lib/locationRules.test.ts).

import { ABROAD_ZONES, cloneAbroadRates, isAbroadRates, type AbroadBracket, type AbroadZone } from './abroadRates'
import type { DeliveryLocation } from './carrierRates'
import { deliveryOptionsFor } from './carriers'

export const CARRIER_NAMES = ['DAO', 'Bring', 'PostNord', 'GLS'] as const
export type CarrierName = (typeof CARRIER_NAMES)[number]

// One weight class of a price list, in DKK. A service point price of null means "not offered".
export type RateBracket = { maxWeight: number; service_point: number | null; home: number }

export type LocationConfig = {
  id: string
  name: string
  // Which carriers the customers at this location can choose.
  carriers: Record<CarrierName, boolean>
  // The standard price list: every carrier uses it unless it has a list of its own below.
  rates: RateBracket[]
  // A carrier's own price list, for a carrier that is priced differently from the standard list.
  carrierRates?: Partial<Record<CarrierName, RateBracket[]>>
  // The standard price list for parcels going abroad (one price per zone and weight class): every
  // carrier uses it unless it has an abroad list of its own below.
  abroadRates: AbroadBracket[]
  // A carrier's own abroad price list. It is separate from the carrier's own Denmark list: a
  // carrier can have its own prices for Denmark, for abroad, for both or for neither.
  carrierAbroadRates?: Partial<Record<CarrierName, AbroadBracket[]>>
  // Per carrier: true books on this shop's own agreement with the carrier, false on Shipmondo's
  // agreement. A carrier that is missing here has not been chosen yet; the server then decides
  // per parcel from what Shipmondo reports.
  ownAgreement?: Partial<Record<CarrierName, boolean>>
  // From version 1.14.0: the prices this location has changed in the price list every shop starts
  // with, by cell (see priceCell). A cell that is missing here follows the standard price list on
  // the server. The four older lists above are still kept, but no longer used or shown.
  priceChanges?: PriceChanges
  // From version 1.15.0: the delivery choices (pickup point, home, business) this location has
  // turned on or off per carrier. A choice that is missing here is on, as long as the carrier has
  // it at all (DELIVERY_OPTIONS in carriers.ts), so a location nobody has touched offers exactly
  // what every location offered before.
  deliveries?: Partial<Record<CarrierName, Partial<Record<DeliveryLocation, boolean>>>>
  // From version 1.15.0: what a carrier costs more than the price list, in percent. The price list
  // is PostNord's price; the other carriers cost it plus this percent (0 = the same price). A
  // carrier that is missing here has the standard percent (DEFAULT_CARRIER_PERCENT).
  carrierPercent?: Partial<Record<CarrierName, number>>
}

// A location's own prices: cell of the price list → whole kroner.
export type PriceChanges = Record<string, number>
// The two price columns of the price list: a pickup point (Denmark only), and an address. Home and
// business cost the same, so they share the "home" column.
export type PriceListColumn = 'service_point' | 'home'

/**
 * The name of one price of the price list: its section (a country group), its column and its
 * weight class, for example "denmark|home|2". The server builds the same names (priceCell in
 * src/lib/priceList.ts); src/lib/locationRules.test.ts fails when they differ.
 */
export const priceCell = (sectionId: string, column: PriceListColumn, maxWeight: number) => `${sectionId}|${column}|${maxWeight}`

const isOwnPrice = (price: unknown): price is number => typeof price === 'number' && Number.isInteger(price) && price > 0

/** Sets the location's own price for one cell. Anything that is not a whole, positive number takes the own price away again. */
export function withPriceChange(location: LocationConfig, cell: string, price: number | undefined): LocationConfig {
  const rest = { ...location.priceChanges }
  if (isOwnPrice(price)) rest[cell] = price
  else delete rest[cell]
  return { ...location, priceChanges: rest }
}

/** Takes away every own price of the location, so it follows the standard price list again. */
export function withoutPriceChanges(location: LocationConfig): LocationConfig {
  return { ...location, priceChanges: {} }
}

/** How many prices the location has changed: all of them, or those of one section of the price list. */
export function priceChangeCount(location: LocationConfig, sectionId?: string): number {
  const cells = Object.keys(location.priceChanges ?? {})
  return sectionId === undefined ? cells.length : cells.filter((cell) => cell.startsWith(`${sectionId}|`)).length
}

// The three delivery choices, in the order the location screen shows them.
export const DELIVERY_CHOICES: DeliveryLocation[] = ['service_point', 'home', 'business']

/** True when the carrier has this delivery choice at all (Bring and DAO have no business delivery). */
export function carrierHasDelivery(carrierName: string, choice: DeliveryLocation): boolean {
  return deliveryOptionsFor(carrierName).includes(choice)
}

/** True when customers at this location can choose this delivery with this carrier. */
export function deliveryOn(location: LocationConfig, carrierName: string | undefined, choice: DeliveryLocation): boolean {
  if (!carrierName || !carrierHasDelivery(carrierName, choice)) return false
  return !isCarrierName(carrierName) || location.deliveries?.[carrierName]?.[choice] !== false
}

/** The delivery choices customers at this location can choose with this carrier, in the order they are shown. */
export function deliveriesFor(location: LocationConfig, carrierName?: string): DeliveryLocation[] {
  return deliveryOptionsFor(carrierName).filter((choice) => deliveryOn(location, carrierName, choice))
}

/** Turns one delivery choice of a carrier on or off at this location. */
export function withDelivery(location: LocationConfig, carrier: CarrierName, choice: DeliveryLocation, on: boolean): LocationConfig {
  return { ...location, deliveries: { ...location.deliveries, [carrier]: { ...location.deliveries?.[carrier], [choice]: on } } }
}

/**
 * True when customers at this location can choose this carrier: it is turned on, and at least one
 * of its delivery choices is. A carrier with every delivery choice off has nothing to offer, so it
 * is left out like a carrier that is turned off.
 */
export function carrierOffered(location: LocationConfig, carrierName: string): boolean {
  return (!isCarrierName(carrierName) || location.carriers[carrierName] !== false) && deliveriesFor(location, carrierName).length > 0
}

// The price list holds PostNord's prices: PostNord is the base. Every other carrier costs the
// PostNord price plus a percent, which each location sets (owner's rule of 22 Dec 2026). 10 % is
// where DAO, Bring and GLS start; 0 means the same price as PostNord. The server adds the percent
// (withCarrierPercent in src/lib/priceList.ts): it is sent with every price and booking request.
export const BASE_PRICE_CARRIER: CarrierName = 'PostNord'
export const DEFAULT_CARRIER_PERCENT: Record<CarrierName, number> = { DAO: 10, Bring: 10, PostNord: 0, GLS: 10 }
// The highest percent the server accepts (carrierPercent in src/lib/validation.ts).
export const HIGHEST_CARRIER_PERCENT = 500

const isPercent = (percent: unknown): percent is number => typeof percent === 'number' && Number.isFinite(percent) && percent >= 0 && percent <= HIGHEST_CARRIER_PERCENT

/** What this carrier costs more than PostNord at this location, in percent. PostNord itself is always 0. */
export function carrierPercentOf(location: LocationConfig, carrier: CarrierName): number {
  if (carrier === BASE_PRICE_CARRIER) return 0
  const own = location.carrierPercent?.[carrier]
  return isPercent(own) ? own : DEFAULT_CARRIER_PERCENT[carrier]
}

/** Sets what a carrier costs more than PostNord at this location. Anything that is not a percent from 0 to the highest counts as 0. */
export function withCarrierPercent(location: LocationConfig, carrier: CarrierName, percent: number): LocationConfig {
  if (carrier === BASE_PRICE_CARRIER) return location
  return { ...location, carrierPercent: { ...location.carrierPercent, [carrier]: isPercent(percent) ? percent : 0 } }
}

/** The percents that go to the server with every price and booking request: one for each carrier that is not PostNord. */
export function carrierPercents(location: LocationConfig): Record<string, number> {
  const percents: Record<string, number> = {}
  for (const carrier of CARRIER_NAMES) if (carrier !== BASE_PRICE_CARRIER) percents[carrier] = carrierPercentOf(location, carrier)
  return percents
}

export function isCarrierName(name: string | undefined): name is CarrierName {
  return CARRIER_NAMES.includes(name as CarrierName)
}

export function hasOwnRates(location: LocationConfig, carrier: CarrierName): boolean {
  return Array.isArray(location.carrierRates?.[carrier])
}

/** The price list that counts for this carrier: its own list, or the location's standard list. */
export function ratesFor(location: LocationConfig, carrierName?: string): RateBracket[] {
  if (isCarrierName(carrierName)) return location.carrierRates?.[carrierName] ?? location.rates
  return location.rates
}

export function hasOwnAbroadRates(location: LocationConfig, carrier: CarrierName): boolean {
  return Array.isArray(location.carrierAbroadRates?.[carrier])
}

/** The abroad price list that counts for this carrier: its own list, or the location's standard abroad list. */
export function abroadRatesFor(location: LocationConfig, carrierName?: string): AbroadBracket[] {
  if (isCarrierName(carrierName)) return location.carrierAbroadRates?.[carrierName] ?? location.abroadRates
  return location.abroadRates
}

/** The location's agreement choice for this carrier, or undefined when none was made. */
export function ownAgreementFor(location: LocationConfig, carrierName?: string): boolean | undefined {
  return isCarrierName(carrierName) ? location.ownAgreement?.[carrierName] : undefined
}

/** Gives the carrier its own price list, starting as a copy of the standard list. */
export function withOwnRates(location: LocationConfig, carrier: CarrierName): LocationConfig {
  if (hasOwnRates(location, carrier)) return location
  return { ...location, carrierRates: { ...location.carrierRates, [carrier]: location.rates.map((bracket) => ({ ...bracket })) } }
}

/** Removes the carrier's own price list, so it uses the standard list again. */
export function withoutOwnRates(location: LocationConfig, carrier: CarrierName): LocationConfig {
  if (!hasOwnRates(location, carrier)) return location
  const rest = { ...location.carrierRates }
  delete rest[carrier]
  return { ...location, carrierRates: rest }
}

/** Gives the carrier its own abroad price list, starting as a copy of the standard abroad list. */
export function withOwnAbroadRates(location: LocationConfig, carrier: CarrierName): LocationConfig {
  if (hasOwnAbroadRates(location, carrier)) return location
  return { ...location, carrierAbroadRates: { ...location.carrierAbroadRates, [carrier]: cloneAbroadRates(location.abroadRates) } }
}

/** Removes the carrier's own abroad price list, so it uses the standard abroad list again. */
export function withoutOwnAbroadRates(location: LocationConfig, carrier: CarrierName): LocationConfig {
  if (!hasOwnAbroadRates(location, carrier)) return location
  const rest = { ...location.carrierAbroadRates }
  delete rest[carrier]
  return { ...location, carrierAbroadRates: rest }
}

export function withOwnAgreement(location: LocationConfig, carrier: CarrierName, ownAgreement: boolean): LocationConfig {
  return { ...location, ownAgreement: { ...location.ownAgreement, [carrier]: ownAgreement } }
}

export type PriceColumn = 'service_point' | 'home'

/** Changes one price in the standard list ('standard') or in a carrier's own list. */
export function withPrice(location: LocationConfig, list: 'standard' | CarrierName, index: number, column: PriceColumn, price: number): LocationConfig {
  const change = (rates: RateBracket[]) => rates.map((bracket, i) => (i === index ? { ...bracket, [column]: price } : bracket))
  if (list === 'standard') return { ...location, rates: change(location.rates) }
  const own = location.carrierRates?.[list]
  return own ? { ...location, carrierRates: { ...location.carrierRates, [list]: change(own) } } : location
}

/** Changes one abroad price in the standard abroad list ('standard') or in a carrier's own abroad list. */
export function withAbroadPrice(location: LocationConfig, list: 'standard' | CarrierName, index: number, zone: AbroadZone, price: number): LocationConfig {
  const change = (rates: AbroadBracket[]) => rates.map((bracket, i) => (i === index ? { ...bracket, prices: { ...bracket.prices, [zone]: price } } : bracket))
  if (list === 'standard') return { ...location, abroadRates: change(location.abroadRates) }
  const own = location.carrierAbroadRates?.[list]
  return own ? { ...location, carrierAbroadRates: { ...location.carrierAbroadRates, [list]: change(own) } } : location
}

export type PriceProblem = { list: 'standard' | CarrierName; from: number; to: number; column: PriceColumn }

/** Every price that is empty or zero, in screen order. A price list with one of these is not saved. */
export function priceProblems(location: LocationConfig): PriceProblem[] {
  const problems: PriceProblem[] = []
  const check = (list: 'standard' | CarrierName, rates: RateBracket[]) =>
    rates.forEach((bracket, i) => {
      const from = i === 0 ? 0 : rates[i - 1].maxWeight
      if (bracket.service_point !== null && !(bracket.service_point > 0)) problems.push({ list, from, to: bracket.maxWeight, column: 'service_point' })
      if (!(bracket.home > 0)) problems.push({ list, from, to: bracket.maxWeight, column: 'home' })
    })
  check('standard', location.rates)
  for (const carrier of CARRIER_NAMES) {
    const own = location.carrierRates?.[carrier]
    if (own) check(carrier, own)
  }
  return problems
}

export type AbroadPriceProblem = { list: 'standard' | CarrierName; from: number; to: number; zone: AbroadZone }

/** Every abroad price that is empty or zero, in screen order. An abroad list with one of these is not saved. */
export function abroadPriceProblems(location: LocationConfig): AbroadPriceProblem[] {
  const problems: AbroadPriceProblem[] = []
  const check = (list: 'standard' | CarrierName, rates: AbroadBracket[]) =>
    rates.forEach((bracket, i) => {
      const from = i === 0 ? 0 : rates[i - 1].maxWeight
      for (const zone of ABROAD_ZONES) if (!(bracket.prices[zone] > 0)) problems.push({ list, from, to: bracket.maxWeight, zone })
    })
  check('standard', location.abroadRates)
  for (const carrier of CARRIER_NAMES) {
    const own = location.carrierAbroadRates?.[carrier]
    if (own) check(carrier, own)
  }
  return problems
}

// What Shipmondo says about one carrier on this tablet's account (from /api/agreements).
// null means it could not be told.
export type AgreementStatus = { own: boolean | null; shipmondo: boolean | null }
export type AgreementStatuses = Partial<Record<CarrierName, AgreementStatus>>

/**
 * Fills in the agreement choice for the carriers nobody has chosen yet, from what Shipmondo
 * reports: own agreement found → on, not found → off. A choice that was already made is never
 * changed. Returns the same object when there is nothing to fill in.
 */
export function withAgreementsFromShipmondo(location: LocationConfig, statuses: AgreementStatuses): LocationConfig {
  const found: Partial<Record<CarrierName, boolean>> = {}
  for (const carrier of CARRIER_NAMES) {
    const own = statuses[carrier]?.own
    if (location.ownAgreement?.[carrier] === undefined && typeof own === 'boolean') found[carrier] = own
  }
  return Object.keys(found).length ? { ...location, ownAgreement: { ...location.ownAgreement, ...found } } : location
}

// A warning for the settings screen when the choice and Shipmondo's answer do not go together.
export type AgreementWarning = 'no_own_agreement' | 'not_on_shipmondo'
export function agreementWarning(choice: boolean | undefined, status: AgreementStatus | undefined): AgreementWarning | undefined {
  if (!status) return undefined
  if (choice === true && status.own === false) return 'no_own_agreement'
  if (choice === false && status.shipmondo === false) return 'not_on_shipmondo'
  return undefined
}

/** Makes saved data from any app version safe to use: unknown or broken parts fall back to the default. */
export function normalizeLocation(saved: Partial<LocationConfig> | undefined, fallback: LocationConfig): LocationConfig {
  if (!saved || typeof saved !== 'object') return fallback
  const isRates = (value: unknown): value is RateBracket[] =>
    Array.isArray(value) && value.length > 0 && value.every((b) => b && typeof b.maxWeight === 'number' && typeof b.home === 'number' && (b.service_point === null || typeof b.service_point === 'number'))
  const carrierRates: Partial<Record<CarrierName, RateBracket[]>> = {}
  const carrierAbroadRates: Partial<Record<CarrierName, AbroadBracket[]>> = {}
  const ownAgreement: Partial<Record<CarrierName, boolean>> = {}
  for (const carrier of CARRIER_NAMES) {
    const own = saved.carrierRates?.[carrier]
    if (isRates(own)) carrierRates[carrier] = own
    const ownAbroad = saved.carrierAbroadRates?.[carrier]
    if (isAbroadRates(ownAbroad)) carrierAbroadRates[carrier] = ownAbroad
    const agreement = saved.ownAgreement?.[carrier]
    if (typeof agreement === 'boolean') ownAgreement[carrier] = agreement
  }
  const priceChanges: PriceChanges = {}
  if (saved.priceChanges && typeof saved.priceChanges === 'object') {
    for (const [cell, price] of Object.entries(saved.priceChanges)) if (isOwnPrice(price)) priceChanges[cell] = price
  }
  // A location saved by an app version before 1.15.0 has neither of these: every delivery choice
  // the carrier has is then on, and the percent is the standard one.
  const deliveries: NonNullable<LocationConfig['deliveries']> = {}
  const carrierPercent: NonNullable<LocationConfig['carrierPercent']> = {}
  for (const carrier of CARRIER_NAMES) {
    const choices: Partial<Record<DeliveryLocation, boolean>> = {}
    for (const choice of DELIVERY_CHOICES) {
      const on = saved.deliveries?.[carrier]?.[choice]
      if (typeof on === 'boolean' && carrierHasDelivery(carrier, choice)) choices[choice] = on
    }
    if (Object.keys(choices).length) deliveries[carrier] = choices
    const percent = saved.carrierPercent?.[carrier]
    if (carrier !== BASE_PRICE_CARRIER && isPercent(percent)) carrierPercent[carrier] = percent
  }
  return {
    id: fallback.id,
    name: typeof saved.name === 'string' && saved.name ? saved.name : fallback.name,
    carriers: { ...fallback.carriers, ...(saved.carriers ?? {}) },
    rates: isRates(saved.rates) ? saved.rates : fallback.rates,
    ...(Object.keys(carrierRates).length ? { carrierRates } : {}),
    // A location saved by an app version before 1.13.0 has no abroad prices yet: it gets the default list.
    abroadRates: isAbroadRates(saved.abroadRates) ? saved.abroadRates : fallback.abroadRates,
    ...(Object.keys(carrierAbroadRates).length ? { carrierAbroadRates } : {}),
    ...(Object.keys(ownAgreement).length ? { ownAgreement } : {}),
    ...(Object.keys(priceChanges).length ? { priceChanges } : {}),
    ...(Object.keys(deliveries).length ? { deliveries } : {}),
    ...(Object.keys(carrierPercent).length ? { carrierPercent } : {}),
  }
}

/** True when two versions of a location hold the same settings (used for "unsaved changes"). */
export function sameSettings(a: LocationConfig, b: LocationConfig): boolean {
  const tidy = (l: LocationConfig) =>
    JSON.stringify({
      carriers: CARRIER_NAMES.map((c) => l.carriers[c]),
      rates: l.rates,
      carrierRates: CARRIER_NAMES.map((c) => l.carrierRates?.[c] ?? null),
      abroadRates: l.abroadRates.map((b) => [b.maxWeight, ...ABROAD_ZONES.map((zone) => b.prices[zone])]),
      carrierAbroadRates: CARRIER_NAMES.map((c) => l.carrierAbroadRates?.[c]?.map((b) => [b.maxWeight, ...ABROAD_ZONES.map((zone) => b.prices[zone])]) ?? null),
      ownAgreement: CARRIER_NAMES.map((c) => l.ownAgreement?.[c] ?? null),
      priceChanges: Object.entries(l.priceChanges ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      // What counts, not what is stored: a choice nobody has touched is the same as one that is on.
      deliveries: CARRIER_NAMES.map((c) => DELIVERY_CHOICES.map((choice) => deliveryOn(l, c, choice))),
      carrierPercent: CARRIER_NAMES.map((c) => carrierPercentOf(l, c)),
    })
  return tidy(a) === tidy(b)
}
