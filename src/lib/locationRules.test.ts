import { describe, expect, it } from 'vitest'
// The tablet app's rules for a shop location. The file has no React Native code in it, so it can
// be checked here together with what the server does with the result.
import {
  DEFAULT_CARRIER_PERCENT,
  abroadPriceProblems,
  abroadRatesFor,
  agreementWarning,
  carrierHasDelivery,
  carrierOffered,
  carrierPercentOf,
  carrierPercents,
  deliveriesFor,
  deliveryOn,
  withCarrierPercent,
  withDelivery,
  hasOwnAbroadRates,
  hasOwnRates,
  normalizeLocation,
  ownAgreementFor,
  priceCell,
  priceChangeCount,
  priceProblems,
  ratesFor,
  sameSettings,
  withAbroadPrice,
  withAgreementsFromShipmondo,
  withOwnAbroadRates,
  withOwnAgreement,
  withOwnRates,
  withPrice,
  withPriceChange,
  withoutPriceChanges,
  withoutOwnAbroadRates,
  withoutOwnRates,
  type LocationConfig,
} from '../../mobile/src/lib/locationRules'
import { DEFAULT_ABROAD_RATES, cloneAbroadRates } from '../../mobile/src/lib/abroadRates'
import { bookingPayload, quotePayload } from '../../mobile/src/lib/payload'
import { DELIVERY_OPTIONS } from '../../mobile/src/lib/carriers'
import type { DeliveryLocation, ShipmentDraft } from '../../mobile/src/lib/types'
import { parseQuoteRequest } from './validation'
import { listedPriceFor, rateForWeight } from './carrierRates'
import { priceCell as serverPriceCell, priceGroupFor } from './priceList'

const location = (over: Partial<LocationConfig> = {}): LocationConfig => ({
  id: 'borups-alle',
  name: 'Pak og Send Borups Allé',
  carriers: { DAO: true, Bring: true, PostNord: true, GLS: true },
  rates: [
    { maxWeight: 1, service_point: 89, home: 119 },
    { maxWeight: 5, service_point: 98, home: 149 },
    { maxWeight: 35, service_point: null, home: 379 },
  ],
  abroadRates: cloneAbroadRates(DEFAULT_ABROAD_RATES),
  ...over,
})

describe('prices per carrier', () => {
  it('uses the standard prices for every carrier until one gets its own', () => {
    const shop = location()
    expect(ratesFor(shop, 'DAO')).toBe(shop.rates)
    expect(ratesFor(shop, undefined)).toBe(shop.rates)
    expect(hasOwnRates(shop, 'DAO')).toBe(false)
  })

  it('starts a carrier\'s own prices as a copy of the standard prices', () => {
    const shop = withOwnRates(location(), 'DAO')
    expect(hasOwnRates(shop, 'DAO')).toBe(true)
    expect(ratesFor(shop, 'DAO')).toEqual(shop.rates)
    expect(ratesFor(shop, 'DAO')).not.toBe(shop.rates)
    expect(ratesFor(shop, 'GLS')).toBe(shop.rates)
  })

  it('changes one carrier\'s price without touching the standard prices or the other carriers', () => {
    const shop = withPrice(withOwnRates(location(), 'DAO'), 'DAO', 0, 'home', 99)
    expect(ratesFor(shop, 'DAO')[0].home).toBe(99)
    expect(shop.rates[0].home).toBe(119)
    expect(ratesFor(shop, 'GLS')[0].home).toBe(119)
  })

  it('changes the standard price for every carrier without its own prices', () => {
    const shop = withPrice(withOwnRates(location(), 'DAO'), 'standard', 0, 'home', 125)
    expect(ratesFor(shop, 'GLS')[0].home).toBe(125)
    expect(ratesFor(shop, 'Bring')[0].home).toBe(125)
    expect(ratesFor(shop, 'DAO')[0].home).toBe(119)
  })

  it('goes back to the standard prices when the own prices are removed', () => {
    const shop = withoutOwnRates(withPrice(withOwnRates(location(), 'DAO'), 'DAO', 0, 'home', 99), 'DAO')
    expect(hasOwnRates(shop, 'DAO')).toBe(false)
    expect(ratesFor(shop, 'DAO')).toBe(shop.rates)
  })

  it('keeps the same object for the same carrier, so the wizard does not redraw for nothing', () => {
    const shop = withOwnRates(location(), 'DAO')
    expect(ratesFor(shop, 'DAO')).toBe(ratesFor(shop, 'DAO'))
  })

  it('finds every empty price and says where it is', () => {
    let shop = withOwnRates(location(), 'GLS')
    shop = withPrice(shop, 'standard', 1, 'home', 0)
    shop = withPrice(shop, 'GLS', 0, 'service_point', 0)
    expect(priceProblems(shop)).toEqual([
      { list: 'standard', from: 1, to: 5, column: 'home' },
      { list: 'GLS', from: 0, to: 1, column: 'service_point' },
    ])
    // "Not offered" (no service point price for the heaviest class) is not a missing price.
    expect(priceProblems(location())).toEqual([])
  })

  it('gives the server the price the tablet shows for the chosen carrier', () => {
    const shop = withPrice(withOwnRates(location(), 'DAO'), 'DAO', 0, 'home', 99)
    const request = (carrierName: string) =>
      parseQuoteRequest({
        originCountry: 'DK',
        originPostalCode: '2200',
        destinationCountry: 'DK',
        destinationPostalCode: '2730',
        carrierName,
        deliveryLocation: 'home',
        sender: { fullName: 'Anna Jensen', address1: 'Borups Allé 1', postalCode: '2200', city: 'København N', country: 'DK', email: 'anna@example.dk', phone: '+45 33257725' },
        recipient: { fullName: 'Mette Hansen', address1: 'Herlev Hovedgade 100', postalCode: '2730', city: 'Herlev', country: 'DK', email: 'mette@example.dk', phone: '+45 44556677' },
        parcels: [{ id: 'parcel-1', weight: 1, length: 30, width: 20, height: 8 }],
        locationRates: ratesFor(shop, carrierName),
      })
    const price = (carrierName: string) => {
      const parsed = request(carrierName)
      if (!parsed.ok) throw new Error('the request was refused')
      return rateForWeight('DK', 'DK', 'home', 1, parsed.data.locationRates)
    }
    expect(price('DAO')).toBe(99)
    expect(price('GLS')).toBe(119)
  })
})

// The price lists of a location, as app versions 1.12.0 and 1.13.0 keep them and send them with
// each request. Tablets on those versions are still priced this way. From version 1.14.0 the
// tablet asks for the shared price list instead (the last test of this block).
describe('abroad prices per location and carrier', () => {
  const address = (country: string) => ({ fullName: 'Anna Jensen', address1: 'Borups Allé 1', postalCode: '2200', city: 'København N', country, email: 'anna@example.dk', phone: '+45 33257725' })
  // What the wizard holds for a parcel with this carrier to this country.
  const draftOf = (carrierName: string, destinationCountry: string, weight = 5): ShipmentDraft => ({
    originCountry: 'DK',
    originPostalCode: '2200',
    destinationCountry,
    destinationPostalCode: '10115',
    carrierName,
    deliveryLocation: 'home',
    sender: address('DK'),
    recipient: address(destinationCountry),
    parcels: [{ id: 'parcel-1', weight, length: 40, width: 30, height: 20 }],
    contentsType: 'GOODS',
    items: [],
  })
  // What an app version before 1.14.0 sends for it from this location: the chosen carrier's
  // Denmark list, and its abroad list only for a parcel that leaves the country.
  const draftFor = (shop: LocationConfig, carrierName: string, destinationCountry: string, weight = 5) => {
    const { priceList, ...route } = quotePayload(draftOf(carrierName, destinationCountry, weight))
    expect(priceList).toBe('shared')
    return { ...route, locationRates: ratesFor(shop, carrierName), ...(destinationCountry !== 'DK' ? { locationAbroadRates: abroadRatesFor(shop, carrierName) } : {}) }
  }
  // The price the server takes from what the tablet sends.
  const price = (request: ReturnType<typeof draftFor>) => {
    const parsed = parseQuoteRequest(request)
    if (!parsed.ok) throw new Error(`the request was refused: ${JSON.stringify(parsed.problems)}`)
    return rateForWeight(parsed.data.originCountry, parsed.data.destinationCountry, 'home', request.parcels[0].weight, parsed.data.locationRates, parsed.data.locationAbroadRates)
  }

  it('starts every location with the price list, for every carrier', () => {
    const shop = location()
    expect(shop.abroadRates).toEqual(DEFAULT_ABROAD_RATES)
    for (const carrier of ['DAO', 'Bring', 'PostNord', 'GLS'] as const) {
      expect(abroadRatesFor(shop, carrier)).toBe(shop.abroadRates)
      expect(hasOwnAbroadRates(shop, carrier)).toBe(false)
    }
    expect(abroadRatesFor(shop, undefined)).toBe(shop.abroadRates)
    expect(price(draftFor(shop, 'GLS', 'DE'))).toBe(389)
  })

  it('lets a location change its own standard abroad price for all carriers', () => {
    // Europe 1, 2 – 5 kg: 389 on the price list, 311 at this location.
    const shop = withAbroadPrice(location(), 'standard', 2, 'europe1', 311)
    expect(price(draftFor(shop, 'GLS', 'DE'))).toBe(311)
    expect(price(draftFor(shop, 'PostNord', 'FR'))).toBe(311)
    // Another zone, another weight class and another location are untouched.
    expect(price(draftFor(shop, 'GLS', 'NO'))).toBe(625)
    expect(price(draftFor(shop, 'GLS', 'DE', 1))).toBe(214)
    expect(price(draftFor(location(), 'GLS', 'DE'))).toBe(389)
    expect(DEFAULT_ABROAD_RATES[2].prices.europe1).toBe(389)
  })

  it("starts a carrier's own abroad prices as a copy of the standard abroad prices", () => {
    const shop = withOwnAbroadRates(location(), 'GLS')
    expect(hasOwnAbroadRates(shop, 'GLS')).toBe(true)
    expect(abroadRatesFor(shop, 'GLS')).toEqual(shop.abroadRates)
    expect(abroadRatesFor(shop, 'GLS')).not.toBe(shop.abroadRates)
    expect(abroadRatesFor(shop, 'DAO')).toBe(shop.abroadRates)
    // Its Denmark prices are a separate choice and still the standard ones.
    expect(hasOwnRates(shop, 'GLS')).toBe(false)
  })

  it("charges a carrier with abroad prices of its own from its own list, the others from the standard list", () => {
    let shop = withOwnAbroadRates(location(), 'GLS')
    shop = withAbroadPrice(shop, 'GLS', 2, 'europe1', 349)
    shop = withAbroadPrice(shop, 'standard', 2, 'europe1', 399)
    expect(price(draftFor(shop, 'GLS', 'DE'))).toBe(349)
    expect(price(draftFor(shop, 'PostNord', 'DE'))).toBe(399)
    expect(price(draftFor(shop, 'DAO', 'DE'))).toBe(399)
    // Greenland with GLS still comes from GLS's own list, which started as a copy.
    expect(price(draftFor(shop, 'GLS', 'GL'))).toBe(736)
  })

  it('goes back to the standard abroad prices when the own abroad prices are removed', () => {
    const shop = withoutOwnAbroadRates(withAbroadPrice(withOwnAbroadRates(location(), 'GLS'), 'GLS', 0, 'greenland', 450), 'GLS')
    expect(hasOwnAbroadRates(shop, 'GLS')).toBe(false)
    expect(abroadRatesFor(shop, 'GLS')).toBe(shop.abroadRates)
    expect(price(draftFor(shop, 'GLS', 'GL', 1))).toBe(487)
  })

  it('keeps Denmark and abroad apart: own Denmark prices do not change the abroad prices', () => {
    const shop = withPrice(withOwnRates(location(), 'DAO'), 'DAO', 0, 'home', 99)
    expect(hasOwnAbroadRates(shop, 'DAO')).toBe(false)
    expect(price(draftFor(shop, 'DAO', 'DE'))).toBe(389)
    expect(price(draftFor(shop, 'DAO', 'DK', 1))).toBe(99)
  })

  it('keeps the same object for the same carrier, so the wizard does not redraw for nothing', () => {
    const shop = withOwnAbroadRates(location(), 'GLS')
    expect(abroadRatesFor(shop, 'GLS')).toBe(abroadRatesFor(shop, 'GLS'))
    expect(abroadRatesFor(shop, 'DAO')).toBe(abroadRatesFor(shop, 'Bring'))
  })

  it('finds every empty abroad price and says where it is', () => {
    let shop = withOwnAbroadRates(location(), 'GLS')
    shop = withAbroadPrice(shop, 'standard', 1, 'greenland', 0)
    shop = withAbroadPrice(shop, 'GLS', 0, 'europe2', 0)
    expect(abroadPriceProblems(shop)).toEqual([
      { list: 'standard', from: 1, to: 2, zone: 'greenland' },
      { list: 'GLS', from: 0, to: 1, zone: 'europe2' },
    ])
    expect(abroadPriceProblems(location())).toEqual([])
    // An empty abroad price is not a missing Denmark price, and the other way round.
    expect(priceProblems(shop)).toEqual([])
  })

  it('asks for the shared price list from version 1.14.0, and sends no price list of the location', () => {
    for (const payload of [quotePayload(draftOf('GLS', 'DE')), quotePayload(draftOf('GLS', 'DK')), bookingPayload(draftOf('GLS', 'GL'), true, 'key-12345678')]) {
      expect(payload.priceList).toBe('shared')
      expect('locationRates' in payload).toBe(false)
      expect('locationAbroadRates' in payload).toBe(false)
    }
    // The server then charges the shared list: Germany, home, 5 kg is 203 in every shop (202,50 on the sheet).
    const parsed = parseQuoteRequest(quotePayload(draftOf('GLS', 'DE')))
    if (!parsed.ok) throw new Error(`the request was refused: ${JSON.stringify(parsed.problems)}`)
    expect(listedPriceFor(parsed.data, 5)).toEqual({ price: 203, area: 'abroad', maxWeight: 5, shared: true })
  })
})

// From version 1.14.0: every shop starts with the price list on the server and keeps only the
// prices it has changed.
describe("a location's own prices for the shared price list", () => {
  const address = (country: string) => ({ fullName: 'Anna Jensen', address1: 'Borups Allé 1', postalCode: '2200', city: 'København N', country, email: 'anna@example.dk', phone: '+45 33257725' })
  const draftOf = (shop: LocationConfig, destinationCountry: string, weight: number): ShipmentDraft => ({
    originCountry: 'DK',
    originPostalCode: '2200',
    destinationCountry,
    destinationPostalCode: '10115',
    carrierName: 'GLS',
    deliveryLocation: 'home',
    sender: address('DK'),
    recipient: address(destinationCountry),
    parcels: [{ id: 'parcel-1', weight, length: 30, width: 20, height: 8 }],
    contentsType: 'GOODS',
    items: [],
    priceChanges: shop.priceChanges,
  })
  // The price the server charges for what the tablet sends.
  const charged = (shop: LocationConfig, destinationCountry: string, weight: number) => {
    const parsed = parseQuoteRequest(quotePayload(draftOf(shop, destinationCountry, weight)))
    if (!parsed.ok) throw new Error(`the request was refused: ${JSON.stringify(parsed.problems)}`)
    return listedPriceFor(parsed.data, weight)?.price
  }

  it('names a price the way the server does', () => {
    for (const [section, column, kg] of [['denmark', 'home', 1], ['denmark', 'service_point', 0.5], [priceGroupFor('DE').id, 'home', 31.5], ['sweden', 'home', 35]] as const) {
      expect(priceCell(section, column, kg)).toBe(serverPriceCell(section, column, kg))
    }
    expect(priceCell('denmark', 'home', 0.5)).toBe('denmark|home|0.5')
  })

  it('starts every location on the standard prices and sends nothing extra', () => {
    const shop = location()
    expect(priceChangeCount(shop)).toBe(0)
    expect('priceChanges' in quotePayload(draftOf(shop, 'DK', 1))).toBe(false)
    expect(charged(shop, 'DK', 1)).toBe(113)
    expect(charged(shop, 'DE', 1)).toBe(203)
  })

  it('charges the price a location has typed, at that location only', () => {
    const shop = withPriceChange(location(), priceCell('denmark', 'home', 1), 99)
    expect(priceChangeCount(shop)).toBe(1)
    expect(priceChangeCount(shop, 'denmark')).toBe(1)
    expect(priceChangeCount(shop, 'sweden')).toBe(0)
    expect(quotePayload(draftOf(shop, 'DK', 1)).priceChanges).toEqual({ 'denmark|home|1': 99 })
    expect(charged(shop, 'DK', 1)).toBe(99)
    // Other weight classes and countries, and another location, keep the standard price.
    expect(charged(shop, 'DK', 2)).toBe(133)
    expect(charged(shop, 'DE', 1)).toBe(203)
    expect(charged(location(), 'DK', 1)).toBe(113)
  })

  it('goes back to the standard price when the field is emptied, and to all standard prices on request', () => {
    let shop = withPriceChange(location(), priceCell('denmark', 'home', 1), 99)
    shop = withPriceChange(shop, priceCell(priceGroupFor('DE').id, 'home', 1), 189)
    expect(priceChangeCount(shop)).toBe(2)
    expect(charged(shop, 'DE', 1)).toBe(189)
    const emptied = withPriceChange(shop, priceCell('denmark', 'home', 1), undefined)
    expect(priceChangeCount(emptied)).toBe(1)
    expect(charged(emptied, 'DK', 1)).toBe(113)
    expect(charged(emptied, 'DE', 1)).toBe(189)
    const standard = withoutPriceChanges(shop)
    expect(priceChangeCount(standard)).toBe(0)
    expect(charged(standard, 'DE', 1)).toBe(203)
    expect('priceChanges' in quotePayload(draftOf(standard, 'DE', 1))).toBe(false)
  })

  it('keeps whole kroner only', () => {
    for (const wrong of [0, -3, 99.5, Number.NaN]) expect(priceChangeCount(withPriceChange(location(), priceCell('denmark', 'home', 1), wrong))).toBe(0)
  })

  it('reads own prices back as they were saved, without anything that is not a price', () => {
    const fallback = location()
    const saved = JSON.parse(JSON.stringify({ ...withPriceChange(location(), 'denmark|home|1', 99), priceChanges: { 'denmark|home|1': 99, 'denmark|home|2': 'abc', 'denmark|home|5': 12.5, 'denmark|home|10': -1 } }))
    expect(normalizeLocation(saved, fallback).priceChanges).toEqual({ 'denmark|home|1': 99 })
    // A location saved by an earlier version has none.
    expect(normalizeLocation(JSON.parse(JSON.stringify(location())), fallback).priceChanges).toBeUndefined()
  })

  it('counts a changed price as a change that has to be saved', () => {
    const shop = location()
    const changed = withPriceChange(shop, 'denmark|home|1', 99)
    expect(sameSettings(shop, changed)).toBe(false)
    expect(sameSettings(changed, withPriceChange(withPriceChange(shop, 'sweden|home|1', 5), 'denmark|home|1', 99))).toBe(false)
    // The same prices typed in another order are the same settings.
    const a = withPriceChange(withPriceChange(shop, 'denmark|home|1', 99), 'sweden|home|1', 250)
    const b = withPriceChange(withPriceChange(shop, 'sweden|home|1', 250), 'denmark|home|1', 99)
    expect(sameSettings(a, b)).toBe(true)
    expect(sameSettings(shop, withPriceChange(changed, 'denmark|home|1', undefined))).toBe(true)
  })
})

describe('own agreement per carrier', () => {
  it('has no choice until one is made', () => {
    expect(ownAgreementFor(location(), 'DAO')).toBeUndefined()
    expect(ownAgreementFor(location(), undefined)).toBeUndefined()
  })

  it('keeps the choice per carrier', () => {
    const shop = withOwnAgreement(withOwnAgreement(location(), 'DAO', false), 'GLS', true)
    expect(ownAgreementFor(shop, 'DAO')).toBe(false)
    expect(ownAgreementFor(shop, 'GLS')).toBe(true)
    expect(ownAgreementFor(shop, 'Bring')).toBeUndefined()
  })

  it('fills in carriers nobody chose for from what Shipmondo reports, once', () => {
    const shop = withOwnAgreement(location(), 'GLS', true)
    const filled = withAgreementsFromShipmondo(shop, { DAO: { own: false, shipmondo: true }, Bring: { own: true, shipmondo: true }, GLS: { own: false, shipmondo: true }, PostNord: { own: null, shipmondo: true } })
    expect(filled.ownAgreement).toEqual({ DAO: false, Bring: true, GLS: true })
    // PostNord could not be told, so it stays "not chosen". GLS was chosen by hand and is kept.
    expect(ownAgreementFor(filled, 'PostNord')).toBeUndefined()
    // Asking again changes nothing.
    expect(withAgreementsFromShipmondo(filled, { DAO: { own: true, shipmondo: true } })).toBe(filled)
  })

  it('warns when the choice and Shipmondo do not go together', () => {
    expect(agreementWarning(true, { own: false, shipmondo: true })).toBe('no_own_agreement')
    expect(agreementWarning(false, { own: true, shipmondo: false })).toBe('not_on_shipmondo')
    expect(agreementWarning(false, { own: false, shipmondo: true })).toBeUndefined()
    expect(agreementWarning(true, { own: true, shipmondo: true })).toBeUndefined()
    expect(agreementWarning(undefined, { own: false, shipmondo: true })).toBeUndefined()
    expect(agreementWarning(true, undefined)).toBeUndefined()
  })
})

describe('saved data', () => {
  const fallback = location()

  it('reads a location saved by an app version before 1.12.0', () => {
    const old = { id: 'borups-alle', name: 'Pak og Send Borups Allé', carriers: { DAO: true, Bring: false, PostNord: true, GLS: true }, rates: [{ maxWeight: 1, service_point: 59, home: 79 }] }
    const read = normalizeLocation(old, fallback)
    expect(read.carriers.Bring).toBe(false)
    expect(read.rates).toEqual(old.rates)
    expect(read.carrierRates).toBeUndefined()
    expect(read.ownAgreement).toBeUndefined()
  })

  it('gives a location saved by an app version before 1.13.0 the abroad price list, and keeps the rest', () => {
    const old = { id: 'borups-alle', name: 'Pak og Send Borups Allé', carriers: { DAO: true, Bring: false, PostNord: true, GLS: true }, rates: [{ maxWeight: 1, service_point: 59, home: 79 }], carrierRates: { DAO: [{ maxWeight: 1, service_point: 49, home: 69 }] }, ownAgreement: { DAO: false } }
    const read = normalizeLocation(old, fallback)
    expect(read.abroadRates).toEqual(DEFAULT_ABROAD_RATES)
    expect(read.carrierAbroadRates).toBeUndefined()
    expect(read.rates).toEqual(old.rates)
    expect(ratesFor(read, 'DAO')[0].home).toBe(69)
    expect(ownAgreementFor(read, 'DAO')).toBe(false)
    expect(read.carriers.Bring).toBe(false)
  })

  it('reads abroad prices back as they were saved', () => {
    const changed = withAbroadPrice(withAbroadPrice(withOwnAbroadRates(fallback, 'GLS'), 'GLS', 0, 'greenland', 450), 'standard', 2, 'europe1', 311)
    const read = normalizeLocation(JSON.parse(JSON.stringify(changed)), fallback)
    expect(read.abroadRates[2].prices.europe1).toBe(311)
    expect(abroadRatesFor(read, 'GLS')[0].prices.greenland).toBe(450)
    expect(abroadRatesFor(read, 'DAO')[0].prices.greenland).toBe(487)
    expect(sameSettings(read, changed)).toBe(true)
  })

  it('falls back to the default abroad list for a broken one', () => {
    const read = normalizeLocation({ abroadRates: [{ maxWeight: 1, prices: { europe1: 214 } }] as never, carrierAbroadRates: { GLS: 'x' as never } }, fallback)
    expect(read.abroadRates).toBe(fallback.abroadRates)
    expect(read.carrierAbroadRates).toBeUndefined()
  })

  it('reads own prices and agreement choices back as they were saved', () => {
    const saved = JSON.parse(JSON.stringify(withOwnAgreement(withPrice(withOwnRates(fallback, 'DAO'), 'DAO', 0, 'home', 99), 'DAO', false)))
    const read = normalizeLocation(saved, fallback)
    expect(ratesFor(read, 'DAO')[0].home).toBe(99)
    expect(ownAgreementFor(read, 'DAO')).toBe(false)
    expect(sameSettings(read, saved)).toBe(true)
  })

  it('falls back to the default for anything broken', () => {
    expect(normalizeLocation(undefined, fallback)).toBe(fallback)
    const read = normalizeLocation({ rates: [], carrierRates: { DAO: 'x' as never }, ownAgreement: { GLS: 'yes' as never } }, fallback)
    expect(read.rates).toBe(fallback.rates)
    expect(read.carrierRates).toBeUndefined()
    expect(read.ownAgreement).toBeUndefined()
  })

  it('tells changed settings from unchanged ones', () => {
    expect(sameSettings(fallback, location())).toBe(true)
    expect(sameSettings(fallback, withOwnAgreement(fallback, 'DAO', false))).toBe(false)
    expect(sameSettings(fallback, withPrice(fallback, 'standard', 0, 'home', 120))).toBe(false)
    expect(sameSettings(fallback, withOwnRates(fallback, 'DAO'))).toBe(false)
    expect(sameSettings(fallback, withAbroadPrice(fallback, 'standard', 0, 'greenland', 500))).toBe(false)
    expect(sameSettings(fallback, withOwnAbroadRates(fallback, 'GLS'))).toBe(false)
    // Typing a price and typing the old one back is not a change.
    expect(sameSettings(fallback, withAbroadPrice(withAbroadPrice(fallback, 'standard', 0, 'greenland', 500), 'standard', 0, 'greenland', 487))).toBe(true)
  })
})

describe('delivery choices and the percent of each carrier (version 1.15.0)', () => {
  const address = (country: string) => ({ fullName: 'Anna Jensen', address1: 'Borups Allé 1', postalCode: '2200', city: 'København N', country, email: 'anna@example.dk', phone: '+45 33257725' })
  // The draft as the app makes it: with the active location's own prices and percents.
  const draftOf = (shop: LocationConfig, carrierName: string, deliveryLocation: DeliveryLocation = 'home', destinationCountry = 'DK', weight = 1): ShipmentDraft => ({
    originCountry: 'DK',
    originPostalCode: '2200',
    destinationCountry,
    destinationPostalCode: '10115',
    carrierName,
    deliveryLocation,
    sender: address('DK'),
    recipient: address(destinationCountry),
    parcels: [{ id: 'parcel-1', weight, length: 30, width: 20, height: 8 }],
    contentsType: 'GOODS',
    items: [],
    priceChanges: shop.priceChanges,
    carrierPercent: carrierPercents(shop),
  })
  // The price the server charges for what the tablet sends.
  const charged = (shop: LocationConfig, carrierName: string, deliveryLocation: DeliveryLocation = 'home', destinationCountry = 'DK', weight = 1) => {
    const parsed = parseQuoteRequest(quotePayload(draftOf(shop, carrierName, deliveryLocation, destinationCountry, weight)))
    if (!parsed.ok) throw new Error(`the request was refused: ${JSON.stringify(parsed.problems)}`)
    return listedPriceFor(parsed.data, weight)?.price
  }
  const CARRIERS = ['DAO', 'Bring', 'PostNord', 'GLS'] as const

  it('starts every location with the delivery choices every location had before', () => {
    const shop = location()
    expect(deliveriesFor(shop, 'PostNord')).toEqual(['service_point', 'home', 'business'])
    expect(deliveriesFor(shop, 'GLS')).toEqual(['service_point', 'home', 'business'])
    expect(deliveriesFor(shop, 'Bring')).toEqual(['service_point', 'home'])
    expect(deliveriesFor(shop, 'DAO')).toEqual(['service_point', 'home'])
    for (const carrier of CARRIERS) {
      expect([carrier, deliveriesFor(shop, carrier)]).toEqual([carrier, DELIVERY_OPTIONS[carrier]])
      expect(carrierOffered(shop, carrier)).toBe(true)
    }
    expect(shop.deliveries).toBeUndefined()
  })

  it('turns one delivery choice of one carrier off, and on again', () => {
    const off = withDelivery(location(), 'GLS', 'business', false)
    expect(deliveriesFor(off, 'GLS')).toEqual(['service_point', 'home'])
    expect(deliveryOn(off, 'GLS', 'business')).toBe(false)
    // The other carriers, and the other choices of the same carrier, stay as they were.
    expect(deliveriesFor(off, 'PostNord')).toEqual(['service_point', 'home', 'business'])
    expect(sameSettings(off, location())).toBe(false)
    const on = withDelivery(off, 'GLS', 'business', true)
    expect(deliveriesFor(on, 'GLS')).toEqual(['service_point', 'home', 'business'])
    // A choice turned on again is the same as one nobody touched: nothing to save.
    expect(sameSettings(on, location())).toBe(true)
  })

  it('never offers a choice the carrier does not have', () => {
    expect(carrierHasDelivery('Bring', 'business')).toBe(false)
    expect(carrierHasDelivery('DAO', 'business')).toBe(false)
    const tried = withDelivery(location(), 'DAO', 'business', true)
    expect(deliveryOn(tried, 'DAO', 'business')).toBe(false)
    expect(deliveriesFor(tried, 'DAO')).toEqual(['service_point', 'home'])
    expect(normalizeLocation(JSON.parse(JSON.stringify(tried)), location()).deliveries).toBeUndefined()
  })

  it('leaves out a carrier with every delivery choice off, like a carrier that is turned off', () => {
    let shop = withDelivery(location(), 'DAO', 'service_point', false)
    expect(carrierOffered(shop, 'DAO')).toBe(true)
    shop = withDelivery(shop, 'DAO', 'home', false)
    expect(deliveriesFor(shop, 'DAO')).toEqual([])
    expect(carrierOffered(shop, 'DAO')).toBe(false)
    expect(carrierOffered(shop, 'Bring')).toBe(true)
    expect(carrierOffered(location({ carriers: { DAO: false, Bring: true, PostNord: true, GLS: true } }), 'DAO')).toBe(false)
  })

  it('starts DAO, Bring and GLS at 10 % on top of the PostNord price', () => {
    const shop = location()
    expect(DEFAULT_CARRIER_PERCENT).toEqual({ DAO: 10, Bring: 10, PostNord: 0, GLS: 10 })
    expect(CARRIERS.map((carrier) => carrierPercentOf(shop, carrier))).toEqual([10, 10, 0, 10])
    expect(carrierPercents(shop)).toEqual({ DAO: 10, Bring: 10, GLS: 10 })
    expect(shop.carrierPercent).toBeUndefined()
    // Denmark, 1 kg: the price list says 83 for a pickup point and 113 for home and business.
    expect([charged(shop, 'PostNord', 'service_point'), charged(shop, 'PostNord'), charged(shop, 'PostNord', 'business')]).toEqual([83, 113, 113])
    expect([charged(shop, 'GLS', 'service_point'), charged(shop, 'GLS'), charged(shop, 'GLS', 'business')]).toEqual([91, 124, 124])
    expect([charged(shop, 'DAO', 'service_point'), charged(shop, 'DAO'), charged(shop, 'Bring')]).toEqual([91, 124, 124])
    // Germany, 5 kg: 203 on the price list.
    expect([charged(shop, 'PostNord', 'home', 'DE', 5), charged(shop, 'GLS', 'home', 'DE', 5)]).toEqual([203, 223])
  })

  it('charges the percent a location has typed, and 0 is the PostNord price', () => {
    const same = withCarrierPercent(location(), 'DAO', 0)
    expect(carrierPercentOf(same, 'DAO')).toBe(0)
    expect(charged(same, 'DAO')).toBe(113)
    // The other carriers keep their percent.
    expect(charged(same, 'GLS')).toBe(124)
    const dearer = withCarrierPercent(location(), 'Bring', 25)
    expect(carrierPercents(dearer)).toEqual({ DAO: 10, Bring: 25, GLS: 10 })
    // 113 + 25 % = 141,25.
    expect(charged(dearer, 'Bring')).toBe(141)
    // PostNord is the price list itself: it has no percent.
    const postnord = withCarrierPercent(location(), 'PostNord', 20)
    expect(carrierPercentOf(postnord, 'PostNord')).toBe(0)
    expect(charged(postnord, 'PostNord')).toBe(113)
    // Anything that is not a percent from 0 to 500 counts as 0.
    for (const wrong of [-5, 900, Number.NaN]) expect(carrierPercentOf(withCarrierPercent(location(), 'GLS', wrong), 'GLS')).toBe(0)
  })

  it("adds the percent to the location's own price too", () => {
    const shop = withPriceChange(location(), priceCell('denmark', 'home', 1), 99)
    expect(charged(shop, 'PostNord')).toBe(99)
    // 99 + 10 % = 108,90.
    expect(charged(shop, 'GLS')).toBe(109)
  })

  it('sends the percents with every request, so the server does not price it like version 1.14', () => {
    const shop = location()
    for (const payload of [quotePayload(draftOf(shop, 'GLS')), bookingPayload(draftOf(shop, 'GLS'), false, 'key-12345678')]) {
      expect(payload.carrierPercent).toEqual({ DAO: 10, Bring: 10, GLS: 10 })
      expect(payload.priceList).toBe('shared')
    }
    // Also when every percent is 0: the server then gets 0, not nothing.
    let none = location()
    for (const carrier of ['DAO', 'Bring', 'GLS'] as const) none = withCarrierPercent(none, carrier, 0)
    expect(quotePayload(draftOf(none, 'GLS')).carrierPercent).toEqual({ DAO: 0, Bring: 0, GLS: 0 })
    expect(charged(none, 'GLS')).toBe(113)
  })

  it('reads both back as they were saved, and gives a location of an earlier version the standard', () => {
    const fallback = location()
    let shop = withDelivery(location(), 'GLS', 'business', false)
    shop = withCarrierPercent(shop, 'DAO', 0)
    const read = normalizeLocation(JSON.parse(JSON.stringify(shop)), fallback)
    expect(read.deliveries).toEqual({ GLS: { business: false } })
    expect(read.carrierPercent).toEqual({ DAO: 0 })
    expect(sameSettings(read, shop)).toBe(true)
    // Anything that is not a switch or a percent is dropped.
    const broken = normalizeLocation(JSON.parse(JSON.stringify({ ...location(), deliveries: { GLS: { home: 'no', business: false }, Other: { home: false } }, carrierPercent: { DAO: 'ten', Bring: -4, GLS: 15, PostNord: 30 } })), fallback)
    expect(broken.deliveries).toEqual({ GLS: { business: false } })
    expect(broken.carrierPercent).toEqual({ GLS: 15 })
    // A location saved by version 1.14 has neither.
    const old = normalizeLocation(JSON.parse(JSON.stringify(location())), fallback)
    expect(old.deliveries).toBeUndefined()
    expect(old.carrierPercent).toBeUndefined()
    expect(deliveriesFor(old, 'GLS')).toEqual(['service_point', 'home', 'business'])
    expect(carrierPercentOf(old, 'GLS')).toBe(10)
  })

  it('counts a changed switch or percent as a change that has to be saved', () => {
    expect(sameSettings(withCarrierPercent(location(), 'GLS', 12), location())).toBe(false)
    // Typing the standard percent is no change.
    expect(sameSettings(withCarrierPercent(location(), 'GLS', 10), location())).toBe(true)
    expect(sameSettings(withDelivery(location(), 'Bring', 'home', false), location())).toBe(false)
  })
})
