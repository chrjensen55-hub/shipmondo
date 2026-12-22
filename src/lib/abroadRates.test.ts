import { describe, expect, it } from 'vitest'
// The tablet app's copy of the abroad price list and zones. The file has no React Native code in
// it, so it can be checked here against the server's copy and against the price list itself.
import { ABROAD_ZONES, DEFAULT_ABROAD_RATES, ZONE_COUNTRIES, abroadPriceFor, abroadZoneFor, cloneAbroadRates, isAbroadRates } from '../../mobile/src/lib/abroadRates'
import { boxSizeFor as appBoxSizeFor } from '../../mobile/src/lib/carrierRates'
import { countries as appCountries } from '../../mobile/src/lib/countries'
import { INTERNATIONAL_BRACKETS, INTL_ZONES, boxSizeFor, intlZoneFor, priceListMatch, rateForWeight, weightBrackets } from './carrierRates'
import { countries, volumetricWeight } from './shipping'

// "POSTPAKKER UDLAND 2026" as printed (15 Dec 2026), row by row:
// weight class, Europa 1, Europa 2, Norge/Schweiz/Liechtenstein, Øvrig udland, Færøerne, Grønland.
const PRICE_LIST: [number, number, number, number, number, number, number][] = [
  [1, 214, 267, 467, 511, 484, 487],
  [2, 259, 298, 510, 625, 512, 590],
  [5, 389, 425, 625, 783, 553, 736],
  [10, 503, 558, 758, 1149, 752, 1154],
  [15, 598, 720, 920, 1605, 1000, 1628],
  [20, 773, 892, 1092, 2060, 1147, 2134],
]
// One country per column of the price list, in the same order.
const SAMPLE_COUNTRY = ['DE', 'GR', 'NO', 'US', 'FO', 'GL']
// The "Europa 1" countries named under the price list.
const EUROPE_1 = ['BE', 'BG', 'CY', 'EE', 'FI', 'FR', 'IE', 'IT', 'HR', 'LV', 'LT', 'LU', 'MT', 'MC', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'GB', 'SE', 'CZ', 'DE', 'HU', 'AT']

describe('the default abroad prices are the price list', () => {
  it('has every price of the price list, for every weight class and zone', () => {
    expect(INTL_ZONES).toEqual(['europe1', 'europe2', 'norway_switzerland_liechtenstein', 'rest_of_world', 'faroe_islands', 'greenland'])
    expect(INTERNATIONAL_BRACKETS.map((b) => [b.maxWeight, ...INTL_ZONES.map((zone) => b.prices[zone])])).toEqual(PRICE_LIST)
  })

  it('charges exactly the printed price to a country of each zone', () => {
    for (const [maxWeight, ...prices] of PRICE_LIST) {
      prices.forEach((price, column) => {
        expect(rateForWeight('DK', SAMPLE_COUNTRY[column], 'home', maxWeight)).toBe(price)
        // A parcel just over the class below pays this class.
        expect(rateForWeight('DK', SAMPLE_COUNTRY[column], 'service_point', maxWeight - 0.01)).toBe(price)
      })
    }
  })

  it('puts every Europa 1 country of the price list in Europe 1, Monaco included', () => {
    for (const code of EUROPE_1) expect(intlZoneFor(code)).toBe('europe1')
    expect(rateForWeight('DK', 'MC', 'home', 5)).toBe(389)
  })

  it('gives Norway, Switzerland and Liechtenstein, the Faroe Islands and Greenland their own column', () => {
    for (const code of ['NO', 'CH', 'LI']) expect(intlZoneFor(code)).toBe('norway_switzerland_liechtenstein')
    expect(intlZoneFor('FO')).toBe('faroe_islands')
    expect(intlZoneFor('GL')).toBe('greenland')
    expect(rateForWeight('DK', 'GL', 'home', 20)).toBe(2134)
    expect(rateForWeight('DK', 'FO', 'home', 15)).toBe(1000)
  })

  it('prices every country that is not named as rest of world', () => {
    for (const code of ['US', 'CA', 'AU', 'CN', 'JP', 'BR', 'ZA']) expect(intlZoneFor(code)).toBe('rest_of_world')
  })

  it('has no price for a parcel heavier than the heaviest class', () => {
    expect(rateForWeight('DK', 'DE', 'home', 20.5)).toBeUndefined()
    expect(priceListMatch('DK', 'DE', 'home', 35)).toBeUndefined()
  })

  it('says which zone and weight class a price came from', () => {
    expect(priceListMatch('DK', 'DE', 'home', 4)).toEqual({ price: 389, area: 'abroad', zone: 'europe1', maxWeight: 5 })
    expect(priceListMatch('DK', 'GL', 'home', 1)).toEqual({ price: 487, area: 'abroad', zone: 'greenland', maxWeight: 1 })
    expect(priceListMatch('DK', 'DK', 'home', 4)).toEqual({ price: 149, area: 'denmark', maxWeight: 5 })
  })
})

describe("a location's own abroad prices", () => {
  it('are charged in place of the default prices', () => {
    const own = cloneAbroadRates(DEFAULT_ABROAD_RATES)
    own[2].prices.europe1 = 311
    expect(rateForWeight('DK', 'DE', 'home', 5, undefined, own)).toBe(311)
    expect(rateForWeight('DK', 'DE', 'home', 5)).toBe(389)
    // The other zones and weight classes of that list are untouched.
    expect(rateForWeight('DK', 'GR', 'home', 5, undefined, own)).toBe(425)
    expect(rateForWeight('DK', 'DE', 'home', 1, undefined, own)).toBe(214)
  })

  it('never count for a parcel inside Denmark', () => {
    const own = cloneAbroadRates(DEFAULT_ABROAD_RATES)
    own[0].prices.europe1 = 999
    expect(rateForWeight('DK', 'DK', 'home', 1, undefined, own)).toBe(119)
  })

  it('never give a parcel away: an empty price is no price', () => {
    const own = cloneAbroadRates(DEFAULT_ABROAD_RATES)
    own[0].prices.greenland = 0
    expect(rateForWeight('DK', 'GL', 'home', 1, undefined, own)).toBeUndefined()
    expect(abroadPriceFor(own, 'GL', 1)).toBeUndefined()
  })
})

describe('the tablet app and the server hold the same list', () => {
  it('has the same zones and the same default prices', () => {
    expect([...ABROAD_ZONES]).toEqual([...INTL_ZONES])
    expect(DEFAULT_ABROAD_RATES).toEqual(INTERNATIONAL_BRACKETS)
  })

  it('puts every country in the same zone', () => {
    const codes = new Set([...countries.map((c) => c.code), ...Object.values(ZONE_COUNTRIES).flat()])
    for (const code of codes) expect(`${code} ${abroadZoneFor(code)}`).toBe(`${code} ${intlZoneFor(code)}`)
  })

  it('gets the same price from the same list', () => {
    for (const [maxWeight] of PRICE_LIST) {
      for (const code of SAMPLE_COUNTRY) expect(abroadPriceFor(DEFAULT_ABROAD_RATES, code, maxWeight)).toBe(rateForWeight('DK', code, 'home', maxWeight))
    }
  })

  it('tells a complete abroad list from a broken one', () => {
    expect(isAbroadRates(DEFAULT_ABROAD_RATES)).toBe(true)
    expect(isAbroadRates([])).toBe(false)
    expect(isAbroadRates([{ maxWeight: 1, prices: { europe1: 214 } }])).toBe(false)
    expect(isAbroadRates('x')).toBe(false)
  })
})

describe('countries that can be chosen', () => {
  it('lists Greenland and the Faroe Islands, in the app and on the web', () => {
    for (const list of [countries, appCountries]) {
      const codes = list.map((c) => c.code)
      expect(codes).toContain('GL')
      expect(codes).toContain('FO')
      expect(new Set(codes).size).toBe(codes.length)
    }
    expect(appCountries).toEqual(countries)
  })

  it('lists every country the price list has a zone for', () => {
    const codes = new Set(countries.map((c) => c.code))
    for (const code of Object.values(ZONE_COUNTRIES).flat()) expect(codes.has(code) ? code : `${code} is missing`).toBe(code)
  })
})

describe('weight classes and their suggested boxes', () => {
  it('shows the weight classes of both price lists on the parcel step of the website', () => {
    // The tablet app shows the classes of the shared price list since 1.14.0 (priceList.test.ts).
    expect(weightBrackets('home')).toEqual([1, 2, 5, 10, 15, 20, 35])
    expect(weightBrackets('service_point')).toEqual([1, 2, 5, 10, 15, 20])
  })

  it('never suggests a box that weighs more by volume than its weight class', () => {
    // The 2 kg class used the 3 kg box (2.6 kg by volume), so it was charged the 5 kg price.
    for (const maxWeight of [1, 2, 5, 10, 15, 20, 35]) {
      expect(volumetricWeight(boxSizeFor(maxWeight))).toBeLessThanOrEqual(maxWeight)
      expect(appBoxSizeFor(maxWeight)).toEqual(boxSizeFor(maxWeight))
    }
  })

  it('charges the price of the chosen weight class when the suggested box is kept', () => {
    for (const [maxWeight, europe1] of PRICE_LIST) {
      const chargeable = Math.max(maxWeight, volumetricWeight(boxSizeFor(maxWeight)))
      expect(rateForWeight('DK', 'DE', 'home', chargeable)).toBe(europe1)
    }
  })
})
