import { describe, expect, it } from 'vitest'
// The tablet app's weight classes, boxes and carriers. These files have no React Native code in
// them, so they can be checked here against the price list.
import { HEAVIEST_35_KG_COUNTRIES, HEAVIEST_PICKUP_POINT_KG, boxSizeFor as appBoxSizeFor, weightClasses } from '../../mobile/src/lib/carrierRates'
import { DELIVERY_OPTIONS } from '../../mobile/src/lib/carriers'
import { formatKg, formatPrice, formatWeightRange } from '../../mobile/src/lib/format'
import { boxSizeFor, listedPriceFor, priceListNote, type DeliveryLocation } from './carrierRates'
import { NORDIC_WEIGHTS, PRICE_GROUPS, WORLD_WEIGHTS, carrierPercentFor, heaviestSharedWeight, priceCell, priceGroupFor, priceListSections, sharedPriceFor, shownWeights, wholeKroner, withCarrierPercent } from './priceList'
import { CARRIER_DELIVERY_CHOICES, priceCheckResult } from './priceCheck'
import { countries, volumetricWeight } from './shipping'
import { parsePriceCheckRequest, parseQuoteRequest } from './validation'

// Rows of the sheet "Pak & Send Prisliste" (prices from 1 January 2027, factor 2), typed from the
// sheet: country, delivery, then the price of each weight column. null is "–" on the sheet.
// Columns: 0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30 and 35 kg (31.5 kg for Europe and the world).
const SHEET: [string, DeliveryLocation, (number | null)[]][] = [
  ['DK', 'service_point', [82.5, 82.5, 82.5, 102.5, 145, 145, 195, 220, 230, null, null, null]],
  ['DK', 'home', [112.5, 112.5, 112.5, 132.5, 172.5, 172.5, 220, 260, 285, 310, 322.5, 347.5]],
  ['DK', 'business', [107.5, 107.5, 107.5, 120, 135, 135, 175, 235, 247.5, 285, 322.5, 347.5]],
  ['FI', 'service_point', [197.5, 197.5, 210, 262.5, 285, 285, 475, 607.5, 732.5, null, null, null]],
  ['SE', 'home', [215, 215, 237.5, 237.5, 237.5, 237.5, 307.5, 380, 437.5, 532.5, 610, 665]],
  ['NO', 'service_point', [343, 343, 353, 411, 441, 441, 535, 619, 695, null, null, null]],
  ['NO', 'business', [387, 387, 397, 469, 505, 505, 623, 719, 813, 877, 943, 1017]],
  // The Faroe Islands, Greenland and Iceland: the "Fly" rows.
  ['FO', 'home', [449, 449, 485, 593, 811, 811, 1025, 1241, 1459, 1677, 1891, 2107]],
  ['GL', 'home', [495, 495, 695, 741, 1021, 1021, 1483, 2223, 2959, 3695, 4433, 4911]],
  ['GL', 'business', [497, 497, 701, 745, 1027, 1027, 1493, 2233, 2971, 3709, 4451, 4931]],
  ['IS', 'home', [545, 545, 553, 647, 673, 673, 899, 1173, 1445, 1573, 1717, 1877]],
  ['DE', 'service_point', [145, 145, 170, 170, 170, 170, 252.5, 337.5, 402.5, null, null, null]],
  ['DE', 'home', [177.5, 177.5, 202.5, 202.5, 202.5, 202.5, 285, 370, 432.5, 550, 642.5, 702.5]],
  ['FR', 'business', [175, 175, 207.5, 207.5, 207.5, 207.5, 305, 400, 485, 615, 720, 797.5]],
  ['GB', 'home', [377, 377, 391, 453, 483, 483, 591, 675, 757, 813, 871, 937]],
  ['CH', 'business', [409, 409, 419, 501, 535, 535, 669, 771, 877, 945, 1019, 1099]],
  ['AT', 'service_point', [322.5, 322.5, 352.5, 507.5, 562.5, 562.5, 682.5, 885, 1055, null, null, null]],
  ['EE', 'home', [350, 350, 375, 530, 585, 585, 705, 907.5, 1077.5, 1207.5, 1347.5, 1477.5]],
  ['ES', 'service_point', [337.5, 337.5, 362.5, 502.5, 537.5, 537.5, 767.5, 902.5, 1040, null, null, null]],
  ['IT', 'home', [362.5, 362.5, 385, 525, 562.5, 562.5, 790, 925, 1062.5, 1197.5, 1335, 1462.5]],
  ['GR', 'home', [490, 490, 510, 620, 632.5, 632.5, 895, 1202.5, 1507.5, 1835, 2010, 2212.5]],
  ['CY', 'home', [525, 525, 535, 652.5, 685, 685, 967.5, 1310, 1650, null, null, null]],
  ['MT', 'business', [607.5, 607.5, 622.5, 755, 797.5, 797.5, 1140, 1547.5, 1955, 2147.5, 2362.5, 2605]],
  ['TR', 'home', [545, 545, 553, 647, 673, 673, 899, 1173, 1445, null, null, null]],
  ['UA', 'business', [611, 611, 623, 729, 763, 763, 1037, 1363, 1689, 1843, 2015, 2209]],
  ['US', 'home', [499, 499, 531, 583, 709, 709, 967, 1341, 1731, null, null, null]],
  ['CA', 'business', [555, 555, 599, 663, 821, 821, 1143, 1609, 2099, null, null, null]],
  ['JP', 'home', [null, 427, 447, 483, 601, 601, 777, 1043, 1317, null, null, null]],
  ['CN', 'business', [465, 465, 495, 537, 683, 683, 905, 1235, 1579, null, null, null]],
  // "Øvrig verden": every country that is not named on the sheet.
  ['AU', 'home', [615, 615, 635, 931, 947, 947, 1595, 2335, 3079, null, null, null]],
  ['BR', 'business', [691, 691, 715, 1069, 1091, 1091, 1867, 2761, 3659, null, null, null]],
]

const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']
const columnsFor = (country: string) => priceGroupFor(country).weights
const LOCATIONS: DeliveryLocation[] = ['service_point', 'home', 'business']
// The rows of the sheet that are in use (owner's rules of 22 Dec 2026): a pickup point only in
// Denmark, and the home row for home and business alike. Each with a country to try it with.
const ROWS_IN_USE = PRICE_GROUPS.flatMap((group) => {
  const country = group.countries[0] ?? 'AU'
  return (group.id === 'denmark' ? (['service_point', 'home'] as const) : (['home'] as const)).map((column) => ({ group, country, column, row: group.prices[column] as readonly (number | null)[] }))
})

describe('the price list is the sheet', () => {
  it('has every price of the sheet rows, column by column', () => {
    for (const [country, location, prices] of SHEET) {
      expect([country, location, priceGroupFor(country).prices[location]]).toEqual([country, location, prices])
    }
  })

  it('uses the 35 kg columns for the Nordic countries and the 31.5 kg columns for the rest', () => {
    expect([...NORDIC_WEIGHTS]).toEqual([0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 35])
    expect([...WORLD_WEIGHTS]).toEqual([0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 31.5])
    for (const country of ['DK', 'FI', 'FO', 'GL', 'IS', 'NO', 'SE']) expect(columnsFor(country)).toBe(NORDIC_WEIGHTS)
    for (const country of ['DE', 'GB', 'AT', 'ES', 'GR', 'CY', 'TR', 'US', 'JP', 'AU']) expect(columnsFor(country)).toBe(WORLD_WEIGHTS)
  })

  it('has twelve prices in every row, never a lower price for a heavier parcel', () => {
    for (const group of PRICE_GROUPS) {
      for (const location of LOCATIONS) {
        const row = group.prices[location]
        if (!row) continue
        expect(row.length).toBe(12)
        const priced = row.filter((price): price is number => price !== null)
        expect(priced.every((price) => price > 0)).toBe(true)
        expect([...priced].sort((a, b) => a - b)).toEqual(priced)
      }
    }
  })

  it('puts every country in one section only, and knows every country it names', () => {
    const named = PRICE_GROUPS.flatMap((group) => group.countries)
    expect(new Set(named).size).toBe(named.length)
    const known = new Set(countries.map((c) => c.code))
    for (const code of named) expect(known.has(code) ? code : `${code} is not in the country list`).toBe(code)
  })

  it('prices every EU country with VAT and the countries outside the EU with the customs fee', () => {
    for (const code of EU) expect([code, priceGroupFor(code).tax]).toEqual([code, 'eu'])
    for (const code of ['NO', 'CH', 'LI', 'GB', 'IS', 'FO', 'GL', 'US', 'CA', 'JP', 'TR', 'AU']) expect([code, priceGroupFor(code).tax]).toEqual([code, 'outside_eu'])
  })

  it('names the countries of each section as the sheet does', () => {
    expect(priceGroupFor('MC').id).toBe(priceGroupFor('DE').id)
    expect(priceGroupFor('FR').id).toBe(priceGroupFor('BE').id)
    expect(priceGroupFor('LI').id).toBe(priceGroupFor('GB').id)
    expect(priceGroupFor('IE').id).toBe(priceGroupFor('ES').id)
    expect(priceGroupFor('MT').id).toBe(priceGroupFor('CY').id)
    expect(priceGroupFor('KR').id).toBe(priceGroupFor('HK').id)
    expect(priceGroupFor('TM').id).toBe(priceGroupFor('AL').id)
    // Not named on the sheet: "Øvrig verden".
    for (const code of ['AU', 'BR', 'IN', 'ZA', 'MX', 'JE', 'GG']) expect(priceGroupFor(code).id).toBe('rest_of_world')
  })
})

describe('the price of a parcel', () => {
  it('is the price of the weight class the parcel falls in, in whole kroner', () => {
    expect(sharedPriceFor('DK', 'DK', 'service_point', 1)).toEqual({ price: 83, maxWeight: 1, group: 'denmark' })
    expect(sharedPriceFor('DK', 'DK', 'home', 1.01)?.price).toBe(133)
    expect(sharedPriceFor('DK', 'DK', 'home', 2)?.price).toBe(133)
    expect(sharedPriceFor('DK', 'DK', 'home', 4.8)).toEqual({ price: 173, maxWeight: 5, group: 'denmark' })
    expect(sharedPriceFor('DK', 'DE', 'home', 5)?.price).toBe(203)
    expect(sharedPriceFor('DK', 'DE', 'home', 31.5)?.price).toBe(703)
    expect(sharedPriceFor('DK', 'US', 'home', 20)?.price).toBe(1731)
    expect(sharedPriceFor('DK', 'GL', 'home', 1)?.price).toBe(695)
  })

  it('never has øre: a sheet price that ends in 50 øre goes up to the next krone', () => {
    // The owner's example: 202,50 becomes 203.
    expect(wholeKroner(202.5)).toBe(203)
    expect(wholeKroner(82.5)).toBe(83)
    expect(wholeKroner(2147.5)).toBe(2148)
    expect(wholeKroner(145)).toBe(145)
    // Every price a customer can be charged: every row in use, column by column.
    let withOere = 0
    for (const { group, country, column, row } of ROWS_IN_USE) {
      group.weights.forEach((kg, i) => {
        const onSheet = row[i]
        if (onSheet === null) return
        // The sheet only has whole kroner and 50 øre.
        expect([group.id, column, kg, (onSheet * 2) % 1]).toEqual([group.id, column, kg, 0])
        if (onSheet % 1 !== 0) withOere += 1
        const charged = sharedPriceFor('DK', country, column, kg)?.price
        expect([group.id, column, kg, charged]).toEqual([group.id, column, kg, Number.isInteger(onSheet) ? onSheet : onSheet + 0.5])
        expect(Number.isInteger(charged)).toBe(true)
      })
    }
    // The sheet does have prices with øre, so the rounding is really used.
    expect(withOere).toBeGreaterThan(40)
  })

  it('charges business like home, for now (the sheet has other business prices)', () => {
    expect(LOCATIONS.map((location) => sharedPriceFor('DK', 'DK', location, 10)?.price)).toEqual([195, 220, 220])
    expect(LOCATIONS.map((location) => sharedPriceFor('DK', 'DK', location, 1)?.price)).toEqual([83, 113, 113])
    expect(sharedPriceFor('DK', 'DE', 'business', 5)?.price).toBe(203)
    expect(sharedPriceFor('DK', 'US', 'business', 20)?.price).toBe(1731)
    // Home stops at 20 kg to Cyprus, so business does too (the sheet's business row goes on to 31,5 kg).
    expect(sharedPriceFor('DK', 'CY', 'business', 20)?.price).toBe(1650)
    expect(sharedPriceFor('DK', 'CY', 'business', 25)).toBeUndefined()
  })

  it('sells a pickup point in Denmark only, for now (the sheet has pickup point prices for other countries)', () => {
    expect(sharedPriceFor('DK', 'DK', 'service_point', 5)?.price).toBe(145)
    for (const country of ['SE', 'NO', 'FI', 'DE', 'FR', 'NL', 'ES', 'AT', 'GB', 'US', 'GL', 'JP', 'AU']) {
      expect([country, sharedPriceFor('DK', country, 'service_point', 1)]).toEqual([country, undefined])
      expect(sharedPriceFor('DK', country, 'home', 1)).toBeDefined()
    }
  })

  it('has no price where the sheet has none', () => {
    // Heavier than the row goes.
    expect(sharedPriceFor('DK', 'DK', 'service_point', 20.5)).toBeUndefined()
    expect(sharedPriceFor('DK', 'DK', 'home', 35.5)).toBeUndefined()
    expect(sharedPriceFor('DK', 'DE', 'home', 32)).toBeUndefined()
    expect(sharedPriceFor('DK', 'US', 'home', 21)).toBeUndefined()
    expect(sharedPriceFor('DK', 'CY', 'home', 25)).toBeUndefined()
    // No weight.
    expect(sharedPriceFor('DK', 'DK', 'home', 0)).toBeUndefined()
  })

  it('charges the lightest class that has a price when a lighter column is empty', () => {
    // Home to Japan has no price in the 0.25 kg column: such a parcel pays the 0.5 kg price.
    expect(sharedPriceFor('DK', 'JP', 'home', 0.2)).toEqual({ price: 427, maxWeight: 0.5, group: 'east_asia' })
  })

  it('is only for parcels sent from Denmark', () => {
    expect(sharedPriceFor('SE', 'SE', 'home', 1)).toBeUndefined()
    expect(sharedPriceFor('DE', 'DK', 'home', 1)).toBeUndefined()
  })

  it('knows the heaviest parcel it has a price for to a country', () => {
    expect(heaviestSharedWeight('DK', 'DK')).toBe(35)
    expect(heaviestSharedWeight('DK', 'DE')).toBe(31.5)
    expect(heaviestSharedWeight('DK', 'CY')).toBe(20)
    expect(heaviestSharedWeight('DK', 'US')).toBe(20)
    expect(heaviestSharedWeight('DK', 'AU')).toBe(20)
    expect(heaviestSharedWeight('SE', 'DK')).toBeUndefined()
  })
})

describe('which price list a request is priced from', () => {
  const lyngby = [{ maxWeight: 1, service_point: 59, home: 79 }]
  const route = { originCountry: 'DK', destinationCountry: 'DK', deliveryLocation: 'service_point' as const }

  it('uses the shared list when the request asks for it, whatever location list comes along', () => {
    expect(listedPriceFor({ ...route, priceList: 'shared', locationRates: lyngby }, 1)).toEqual({ price: 83, area: 'denmark', maxWeight: 1, shared: true })
    expect(listedPriceFor({ ...route, destinationCountry: 'DE', deliveryLocation: 'home', priceList: 'shared' }, 5)).toEqual({ price: 203, area: 'abroad', maxWeight: 5, shared: true })
    // A pickup point outside Denmark, and a parcel heavier than the list goes: no list price.
    expect(listedPriceFor({ ...route, destinationCountry: 'DE', priceList: 'shared' }, 5)).toBeUndefined()
    expect(listedPriceFor({ ...route, destinationCountry: 'US', deliveryLocation: 'home', priceList: 'shared' }, 25)).toBeUndefined()
  })

  it("keeps pricing older app versions from the location's own list", () => {
    expect(listedPriceFor({ ...route, locationRates: lyngby }, 1)).toEqual({ price: 59, area: 'denmark', maxWeight: 1 })
    expect(listedPriceFor({ ...route, destinationCountry: 'DE' }, 5)).toEqual({ price: 389, area: 'abroad', zone: 'europe1', maxWeight: 5 })
  })

  it('tells the review step that the price is from the shared list', () => {
    expect(priceListNote(listedPriceFor({ ...route, priceList: 'shared' }, 1))).toEqual({ priceList: { area: 'denmark', maxWeight: 1, shared: true } })
    expect(priceListNote(listedPriceFor({ ...route, destinationCountry: 'US', deliveryLocation: 'home', priceList: 'shared' }, 25))).toEqual({ offPriceList: true })
  })

  it('accepts a request for the shared list and refuses a list it does not know', () => {
    const address = (country: string) => ({ fullName: 'Anna Jensen', address1: 'Gl. Kongevej 163', postalCode: '1850', city: 'Frederiksberg C', country, email: 'anna@example.dk', phone: '+45 33257725' })
    const request = { originCountry: 'DK', originPostalCode: '1850', destinationCountry: 'DE', destinationPostalCode: '10115', carrierName: 'GLS', deliveryLocation: 'home', sender: address('DK'), recipient: address('DE'), parcels: [{ id: 'parcel-1', weight: 5, length: 40, width: 30, height: 20 }] }
    const parsed = parseQuoteRequest({ ...request, priceList: 'shared' })
    expect(parsed.ok && parsed.data.priceList).toBe('shared')
    const older = parseQuoteRequest(request)
    expect(older.ok && older.data.priceList).toBeUndefined()
    const unknown = parseQuoteRequest({ ...request, priceList: 'something else' })
    expect(unknown.ok ? [] : unknown.problems).toEqual([{ path: 'priceList', problem: 'invalid' }])
  })
})

describe('the weight classes the tablet app shows', () => {
  const appCountries = ['DK', 'FI', 'FO', 'GL', 'IS', 'NO', 'SE', 'DE', 'FR', 'MC', 'GB', 'CH', 'AT', 'ES', 'BG', 'GR', 'CY', 'TR', 'US', 'JP', 'AU', 'JE']

  it('end at the heaviest column of the country', () => {
    for (const country of appCountries) {
      const classes = weightClasses(country)
      expect([country, classes[classes.length - 1]]).toEqual([country, columnsFor(country)[11]])
    }
    // Every country named as going up to 35 kg does, and no other.
    const heavy = PRICE_GROUPS.filter((group) => group.weights === NORDIC_WEIGHTS).flatMap((group) => group.countries)
    expect([...HEAVIEST_35_KG_COUNTRIES].sort()).toEqual([...heavy].sort())
  })

  it('leave out only columns that cost the same as the next class in every row', () => {
    // The app shows 0.5 and 5 kg, not 0.25 and 3 kg. Whatever the customer chooses instead of a
    // column of the sheet must cost what that column costs.
    for (const { group, country, column, row } of ROWS_IN_USE) {
      const classes = weightClasses(country)
      group.weights.forEach((kg, i) => {
        if (row[i] === null) return
        const chosen = classes.find((shown) => shown >= kg)
        expect([group.id, column, kg, chosen === undefined ? undefined : sharedPriceFor('DK', country, column, chosen)?.price]).toEqual([group.id, column, kg, wholeKroner(row[i] as number)])
      })
    }
  })

  it('are the classes the server shows a shop for each country group', () => {
    for (const group of PRICE_GROUPS) {
      const country = group.countries[0] ?? 'AU'
      expect([group.id, shownWeights(group)]).toEqual([group.id, weightClasses(country)])
    }
  })

  it('are all columns of the sheet', () => {
    for (const country of appCountries) for (const kg of weightClasses(country)) expect(columnsFor(country).includes(kg) ? kg : `${kg} kg is not a column for ${country}`).toBe(kg)
    expect(weightClasses()).toEqual([0.5, 1, 2, 5, 10, 15, 20, 25, 30, 35])
    expect(weightClasses('DE')).toEqual([0.5, 1, 2, 5, 10, 15, 20, 25, 30, 31.5])
  })

  it('stop at the heaviest pickup point price for a pickup point', () => {
    let heaviest = 0
    for (const group of PRICE_GROUPS) group.prices.service_point?.forEach((price, i) => (heaviest = price !== null ? Math.max(heaviest, group.weights[i]) : heaviest))
    expect(HEAVIEST_PICKUP_POINT_KG).toBe(heaviest)
    expect(weightClasses(undefined, 'service_point')).toEqual([0.5, 1, 2, 5, 10, 15, 20])
    expect(weightClasses(undefined, 'home')).toEqual(weightClasses())
  })

  it('come with a box that is charged in the same weight class', () => {
    for (const country of ['DK', 'DE']) {
      for (const kg of weightClasses(country)) {
        const box = appBoxSizeFor(kg)
        expect(box).toEqual(boxSizeFor(kg))
        expect(volumetricWeight(box)).toBeLessThanOrEqual(kg)
        // The server charges the larger of weight and weight by volume.
        const chargeable = Math.max(kg, volumetricWeight(box))
        expect(sharedPriceFor('DK', country, 'home', chargeable)?.price).toBe(sharedPriceFor('DK', country, 'home', kg)?.price)
      }
    }
  })
})

describe('the price check', () => {
  const everyone = () => true

  it('knows the carriers and delivery choices of the tablet app', () => {
    expect(Object.keys(CARRIER_DELIVERY_CHOICES).sort()).toEqual(Object.keys(DELIVERY_OPTIONS).sort())
    for (const carrier of Object.keys(DELIVERY_OPTIONS)) expect([carrier, CARRIER_DELIVERY_CHOICES[carrier]]).toEqual([carrier, DELIVERY_OPTIONS[carrier]])
  })

  it('lists every carrier with the price of each delivery choice in whole kroner, the same price for every carrier', () => {
    const { options, reason } = priceCheckResult('DK', 'DK', 1, everyone)
    expect(reason).toBeUndefined()
    expect(options).toEqual([
      { carrier: 'DAO', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'DAO', deliveryLocation: 'home', price: 113, maxWeight: 1 },
      { carrier: 'Bring', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'Bring', deliveryLocation: 'home', price: 113, maxWeight: 1 },
      { carrier: 'PostNord', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'PostNord', deliveryLocation: 'home', price: 113, maxWeight: 1 },
      { carrier: 'PostNord', deliveryLocation: 'business', price: 113, maxWeight: 1 },
      { carrier: 'GLS', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'GLS', deliveryLocation: 'home', price: 113, maxWeight: 1 },
      { carrier: 'GLS', deliveryLocation: 'business', price: 113, maxWeight: 1 },
    ])
  })

  it('leaves out a delivery choice the price list has no price for', () => {
    // 25 kg inside Denmark: no pickup point price.
    expect(priceCheckResult('DK', 'DK', 25, everyone).options.map((o) => `${o.carrier} ${o.deliveryLocation} ${o.price}`)).toEqual(['DAO home 310', 'Bring home 310', 'PostNord home 310', 'PostNord business 310', 'GLS home 310', 'GLS business 310'])
    // Outside Denmark no pickup point is sold: home and business only, also where the sheet has a pickup point row.
    for (const country of ['GB', 'DE', 'SE', 'NO']) expect(priceCheckResult('DK', country, 2, everyone).options.every((o) => o.deliveryLocation !== 'service_point')).toBe(true)
    expect(priceCheckResult('DK', 'DE', 2, everyone).options.map((o) => `${o.carrier} ${o.deliveryLocation} ${o.price}`)).toEqual(['DAO home 203', 'Bring home 203', 'PostNord home 203', 'PostNord business 203', 'GLS home 203', 'GLS business 203'])
  })

  it('leaves out a carrier that has no product for the country', () => {
    const onlyPostNordAndGls = (carrier: string) => carrier === 'PostNord' || carrier === 'GLS'
    const { options } = priceCheckResult('DK', 'DE', 5, onlyPostNordAndGls)
    expect([...new Set(options.map((o) => o.carrier))]).toEqual(['PostNord', 'GLS'])
    expect(options.find((o) => o.carrier === 'GLS' && o.deliveryLocation === 'home')?.price).toBe(203)
  })

  it('says why when there is nothing to offer', () => {
    expect(priceCheckResult('DK', 'US', 25, everyone)).toEqual({ options: [], reason: 'no_price', heaviest: 20 })
    expect(priceCheckResult('DK', 'DE', 35, everyone)).toEqual({ options: [], reason: 'no_price', heaviest: 31.5 })
    expect(priceCheckResult('DK', 'DE', 5, () => false)).toEqual({ options: [], reason: 'no_carrier' })
  })

  it('needs a country and a weight, and takes Denmark as the sender when none is given', () => {
    const ok = parsePriceCheckRequest({ destinationCountry: 'DE', weight: 5 })
    expect(ok.ok && ok.data).toEqual({ originCountry: 'DK', destinationCountry: 'DE', weight: 5, priceChanges: undefined })
    const noWeight = parsePriceCheckRequest({ destinationCountry: 'DE' })
    expect(noWeight.ok ? [] : noWeight.problems).toEqual([{ path: 'weight', problem: 'missing' }])
    const noCountry = parsePriceCheckRequest({ weight: 5 })
    expect(noCountry.ok ? [] : noCountry.problems).toEqual([{ path: 'recipient.country', problem: 'missing' }])
  })
})

describe("a shop's own prices", () => {
  const DE = priceGroupFor('DE').id

  it('uses a changed price instead of the standard one, for home and business alike', () => {
    const changes = { [priceCell('denmark', 'home', 1)]: 99 }
    expect(sharedPriceFor('DK', 'DK', 'home', 1, changes)).toEqual({ price: 99, maxWeight: 1, group: 'denmark', changed: true })
    expect(sharedPriceFor('DK', 'DK', 'business', 1, changes)?.price).toBe(99)
    // The pickup point price, the other weight classes and the other countries keep the standard price.
    expect(sharedPriceFor('DK', 'DK', 'service_point', 1, changes)?.price).toBe(83)
    expect(sharedPriceFor('DK', 'DK', 'home', 0.5, changes)?.price).toBe(113)
    expect(sharedPriceFor('DK', 'DK', 'home', 2, changes)?.price).toBe(133)
    expect(sharedPriceFor('DK', 'SE', 'home', 1, changes)?.price).toBe(238)
  })

  it('changes a whole shown weight class, also where the sheet has two columns for it', () => {
    // 2 - 5 kg is the 3 kg and the 5 kg column of the sheet; 0 - 0,5 kg is 0,25 and 0,5.
    const changes = { [priceCell(DE, 'home', 5)]: 199, [priceCell(DE, 'home', 0.5)]: 150 }
    for (const kg of [2.1, 3, 4, 5]) expect([kg, sharedPriceFor('DK', 'DE', 'home', kg, changes)?.price]).toEqual([kg, 199])
    for (const kg of [0.1, 0.25, 0.4, 0.5]) expect([kg, sharedPriceFor('DK', 'DE', 'home', kg, changes)?.price]).toEqual([kg, 150])
    expect(sharedPriceFor('DK', 'DE', 'home', 2, changes)?.price).toBe(203)
    expect(sharedPriceFor('DK', 'FR', 'home', 5, changes)?.price).toBe(199)
    expect(sharedPriceFor('DK', 'ES', 'home', 5, changes)?.price).toBe(563)
  })

  it('ignores a change that is not a whole, positive number, and a change for a cell the list does not have', () => {
    for (const wrong of [0, -5, 99.5, Number.NaN]) expect(sharedPriceFor('DK', 'DK', 'home', 1, { [priceCell('denmark', 'home', 1)]: wrong })?.price).toBe(113)
    expect(sharedPriceFor('DK', 'DK', 'home', 1, { 'denmark|home|7': 50, 'nowhere|home|1': 50 })?.price).toBe(113)
    // A change cannot sell what the list does not sell.
    expect(sharedPriceFor('DK', 'DE', 'service_point', 1, { [priceCell(DE, 'service_point', 1)]: 50 })).toBeUndefined()
    expect(sharedPriceFor('DK', 'US', 'home', 25, { [priceCell(priceGroupFor('US').id, 'home', 25)]: 50 })).toBeUndefined()
  })

  it('shows up in the price check and in the price of the request', () => {
    const changes = { [priceCell('denmark', 'service_point', 1)]: 75 }
    const check = priceCheckResult('DK', 'DK', 1, () => true, changes)
    expect(check.options.filter((o) => o.deliveryLocation === 'service_point').map((o) => o.price)).toEqual([75, 75, 75, 75])
    expect(check.options.filter((o) => o.deliveryLocation === 'home').map((o) => o.price)).toEqual([113, 113, 113, 113])
    expect(listedPriceFor({ originCountry: 'DK', destinationCountry: 'DK', deliveryLocation: 'service_point', priceList: 'shared', priceChanges: changes }, 1)?.price).toBe(75)
  })

  it('accepts whole kroner only in a request', () => {
    expect(parsePriceCheckRequest({ destinationCountry: 'DK', weight: 1, priceChanges: { 'denmark|home|1': 99 } }).ok).toBe(true)
    for (const wrong of [99.5, 0, -1]) {
      const parsed = parsePriceCheckRequest({ destinationCountry: 'DK', weight: 1, priceChanges: { 'denmark|home|1': wrong } })
      expect(parsed.ok ? [] : parsed.problems.map((problem) => problem.path)).toEqual(['priceChanges.denmark|home|1'])
    }
  })
})

describe('the percent a carrier costs more than PostNord (app 1.15.0 and later)', () => {
  const everyone = () => true
  // What a tablet sends when its location has changed nothing: 10 % for the three other carriers.
  const percents = { DAO: 10, Bring: 10, GLS: 10 }
  const pricesOf = (options: { carrier: string; price: number }[], carrier: string) => options.filter((o) => o.carrier === carrier).map((o) => o.price)

  it('adds the percent in whole kroner, and 50 øre goes up', () => {
    // 83 + 10 % = 91,30. 113 + 10 % = 124,30. 85 + 10 % = 93,50. 203 + 10 % = 223,30.
    expect([83, 113, 85, 203].map((price) => withCarrierPercent(price, 10))).toEqual([91, 124, 94, 223])
    expect(withCarrierPercent(113, 0)).toBe(113)
    expect(withCarrierPercent(83, 7.5)).toBe(89)
    expect(withCarrierPercent(100, 25)).toBe(125)
  })

  it('finds the percent of a carrier by its name, however Shipmondo writes it', () => {
    expect(carrierPercentFor({ DAO: 10, GLS: 5 }, 'DAO')).toBe(10)
    expect(carrierPercentFor({ DAO: 10, GLS: 5 }, 'dao')).toBe(10)
    expect(carrierPercentFor({ DAO: 10, GLS: 5 }, 'GLS')).toBe(5)
    expect(carrierPercentFor({ DAO: 10, GLS: 5 }, 'PostNord')).toBe(0)
    expect(carrierPercentFor({ DAO: 0 }, 'DAO')).toBe(0)
    expect(carrierPercentFor(undefined, 'DAO')).toBe(0)
    expect(carrierPercentFor({ DAO: 10 }, undefined)).toBe(0)
  })

  it('makes DAO, Bring and GLS cost the PostNord price plus their percent in the price check', () => {
    const { options } = priceCheckResult('DK', 'DK', 1, everyone, undefined, percents)
    expect(pricesOf(options, 'PostNord')).toEqual([83, 113, 113])
    expect(pricesOf(options, 'DAO')).toEqual([91, 124])
    expect(pricesOf(options, 'Bring')).toEqual([91, 124])
    expect(pricesOf(options, 'GLS')).toEqual([91, 124, 124])
    // Abroad: Germany, 5 kg, home and business.
    const germany = priceCheckResult('DK', 'DE', 5, everyone, undefined, percents).options
    expect(pricesOf(germany, 'PostNord')).toEqual([203, 203])
    expect(pricesOf(germany, 'GLS')).toEqual([223, 223])
  })

  it('takes each carrier at its own percent, and 0 is the PostNord price', () => {
    const { options } = priceCheckResult('DK', 'DK', 1, everyone, undefined, { DAO: 0, Bring: 25, GLS: 10 })
    expect(pricesOf(options, 'DAO')).toEqual([83, 113])
    expect(pricesOf(options, 'Bring')).toEqual([104, 141])
    expect(pricesOf(options, 'GLS')).toEqual([91, 124, 124])
  })

  it('charges every carrier the same when the tablet sends no percents (app 1.14)', () => {
    const { options } = priceCheckResult('DK', 'DK', 1, everyone)
    for (const carrier of ['DAO', 'Bring', 'GLS']) expect(pricesOf(options, carrier).slice(0, 2)).toEqual([83, 113])
  })

  it("adds the percent to the shop's own price where the shop has changed one", () => {
    const changes = { [priceCell('denmark', 'home', 1)]: 99 }
    const { options } = priceCheckResult('DK', 'DK', 1, everyone, changes, percents)
    expect(pricesOf(options, 'PostNord')).toEqual([83, 99, 99])
    // 99 + 10 % = 108,90.
    expect(pricesOf(options, 'GLS')).toEqual([91, 109, 109])
  })

  it('prices a request for a carrier the same way as the price check, and says which percent was added', () => {
    const request = { originCountry: 'DK', destinationCountry: 'DK', deliveryLocation: 'home' as const, priceList: 'shared' as const, carrierPercent: percents }
    expect(listedPriceFor({ ...request, carrierName: 'GLS' }, 1)).toEqual({ price: 124, area: 'denmark', maxWeight: 1, shared: true, percent: 10 })
    expect(listedPriceFor({ ...request, carrierName: 'PostNord' }, 1)).toEqual({ price: 113, area: 'denmark', maxWeight: 1, shared: true })
    // The carrier of a quote counts before the carrier of the request.
    expect(listedPriceFor({ ...request, carrierName: 'PostNord' }, 1, 'dao')?.price).toBe(124)
    expect(priceListNote(listedPriceFor({ ...request, carrierName: 'GLS' }, 1))).toEqual({ priceList: { area: 'denmark', maxWeight: 1, shared: true, percent: 10 } })
    // An older app version's request has no shared list: a percent sent along by mistake changes nothing.
    expect(listedPriceFor({ originCountry: 'DK', destinationCountry: 'DK', deliveryLocation: 'home', carrierName: 'GLS', carrierPercent: percents }, 1)?.price).toBe(119)
  })

  it('accepts a percent from 0 to 500 in a request, and nothing else', () => {
    expect(parsePriceCheckRequest({ destinationCountry: 'DK', weight: 1, carrierPercent: { DAO: 10, Bring: 0, GLS: 12.5 } }).ok).toBe(true)
    expect(parsePriceCheckRequest({ destinationCountry: 'DK', weight: 1, carrierPercent: {} }).ok).toBe(true)
    for (const wrong of [-1, 501, '10']) {
      const parsed = parsePriceCheckRequest({ destinationCountry: 'DK', weight: 1, carrierPercent: { GLS: wrong } })
      expect(parsed.ok ? [] : parsed.problems.map((problem) => problem.path)).toEqual(['carrierPercent.GLS'])
    }
  })
})

describe('the standard price list as the location screen shows it', () => {
  const sections = priceListSections()

  it('has one section per country group, with the shown weight classes', () => {
    expect(sections.map((section) => section.id)).toEqual(PRICE_GROUPS.map((group) => group.id))
    const denmark = sections[0]
    expect(denmark.weights).toEqual([0.5, 1, 2, 5, 10, 15, 20, 25, 30, 35])
    expect(denmark.prices).toEqual({ service_point: [83, 83, 103, 145, 195, 220, 230, null, null, null], home: [113, 113, 133, 173, 220, 260, 285, 310, 323, 348] })
    const germany = sections.find((section) => section.countries.includes('DE'))
    expect(germany?.weights).toEqual([0.5, 1, 2, 5, 10, 15, 20, 25, 30, 31.5])
    // Outside Denmark: one column, for home and business. No pickup point.
    expect(germany?.prices).toEqual({ home: [178, 203, 203, 203, 285, 370, 433, 550, 643, 703] })
    expect(sections.find((section) => section.countries.includes('US'))?.prices).toEqual({ home: [499, 531, 583, 709, 967, 1341, 1731, null, null, null] })
  })

  it('shows exactly what a parcel is charged, cell by cell', () => {
    for (const section of sections) {
      const country = section.countries[0] ?? 'AU'
      for (const column of ['service_point', 'home'] as const) {
        const row = section.prices[column]
        if (!row) {
          if (column === 'service_point') expect(sharedPriceFor('DK', country, 'service_point', 1)).toBeUndefined()
          continue
        }
        section.weights.forEach((kg, i) => {
          expect([section.id, column, kg, sharedPriceFor('DK', country, column, kg)?.price ?? null]).toEqual([section.id, column, kg, row[i]])
          // And a changed cell changes that parcel.
          if (row[i] !== null) expect(sharedPriceFor('DK', country, column, kg, { [priceCell(section.id, column, kg)]: 7 })?.price).toBe(7)
        })
      }
      expect(section.prices.business).toBeUndefined()
    }
  })
})

describe('prices and weights as the customer reads them', () => {
  it('writes øre with a decimal comma in Danish and a point in English, and whole kroner without decimals', () => {
    expect(formatPrice(82.5, 'da')).toBe('82,50')
    expect(formatPrice(82.5, 'en')).toBe('82.50')
    expect(formatPrice(145, 'da')).toBe('145')
    expect(formatPrice(1062.5, 'da')).toBe('1062,50')
    expect(formatPrice(2959, 'en')).toBe('2959')
  })

  it('writes the weight classes the same way', () => {
    expect(formatKg(0.5, 'da')).toBe('0,5')
    expect(formatKg(31.5, 'en')).toBe('31.5')
    expect(formatWeightRange(0, 0.5, 'da')).toBe('0 - 0,5 kg')
    expect(formatWeightRange(30, 31.5, 'en')).toBe('30 - 31.5 kg')
    expect(formatWeightRange(2, 5, 'da')).toBe('2 - 5 kg')
  })
})
