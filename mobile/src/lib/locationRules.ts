// What a shop location is made of, and the rules for reading it. No React Native code in here, so
// the server's tests can check it too (src/lib/locationRules.test.ts).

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
  // Per carrier: true books on this shop's own agreement with the carrier, false on Shipmondo's
  // agreement. A carrier that is missing here has not been chosen yet; the server then decides
  // per parcel from what Shipmondo reports.
  ownAgreement?: Partial<Record<CarrierName, boolean>>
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
  const ownAgreement: Partial<Record<CarrierName, boolean>> = {}
  for (const carrier of CARRIER_NAMES) {
    const own = saved.carrierRates?.[carrier]
    if (isRates(own)) carrierRates[carrier] = own
    const agreement = saved.ownAgreement?.[carrier]
    if (typeof agreement === 'boolean') ownAgreement[carrier] = agreement
  }
  return {
    id: fallback.id,
    name: typeof saved.name === 'string' && saved.name ? saved.name : fallback.name,
    carriers: { ...fallback.carriers, ...(saved.carriers ?? {}) },
    rates: isRates(saved.rates) ? saved.rates : fallback.rates,
    ...(Object.keys(carrierRates).length ? { carrierRates } : {}),
    ...(Object.keys(ownAgreement).length ? { ownAgreement } : {}),
  }
}

/** True when two versions of a location hold the same settings (used for "unsaved changes"). */
export function sameSettings(a: LocationConfig, b: LocationConfig): boolean {
  const tidy = (l: LocationConfig) =>
    JSON.stringify({
      carriers: CARRIER_NAMES.map((c) => l.carriers[c]),
      rates: l.rates,
      carrierRates: CARRIER_NAMES.map((c) => l.carrierRates?.[c] ?? null),
      ownAgreement: CARRIER_NAMES.map((c) => l.ownAgreement?.[c] ?? null),
    })
  return tidy(a) === tidy(b)
}
