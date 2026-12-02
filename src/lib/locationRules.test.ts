import { describe, expect, it } from 'vitest'
// The tablet app's rules for a shop location. The file has no React Native code in it, so it can
// be checked here together with what the server does with the result.
import {
  agreementWarning,
  hasOwnRates,
  normalizeLocation,
  ownAgreementFor,
  priceProblems,
  ratesFor,
  sameSettings,
  withAgreementsFromShipmondo,
  withOwnAgreement,
  withOwnRates,
  withPrice,
  withoutOwnRates,
  type LocationConfig,
} from '../../mobile/src/lib/locationRules'
import { parseQuoteRequest } from './validation'
import { rateForWeight } from './carrierRates'

const location = (over: Partial<LocationConfig> = {}): LocationConfig => ({
  id: 'borups-alle',
  name: 'Pak og Send Borups Allé',
  carriers: { DAO: true, Bring: true, PostNord: true, GLS: true },
  rates: [
    { maxWeight: 1, service_point: 89, home: 119 },
    { maxWeight: 5, service_point: 98, home: 149 },
    { maxWeight: 35, service_point: null, home: 379 },
  ],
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
  })
})
