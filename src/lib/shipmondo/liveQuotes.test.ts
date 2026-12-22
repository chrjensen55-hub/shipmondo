import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShipmondoProduct } from './types'

// The price a live account gets (not SHIPMONDO_MOCK_MODE), with Shipmondo itself replaced by
// stand-ins: its product list and its own prices. Nothing is sent to Shipmondo.

const listProducts = vi.fn()
const post = vi.fn()

vi.mock('./products', () => ({ listProducts: (...args: unknown[]) => listProducts(...args) }))
vi.mock('./client', () => ({
  ShipmondoClient: { create: async () => ({ isConfigured: () => true, post: (...args: unknown[]) => post(...args) }) },
}))

// Loaded inside each test, after the stand-ins above are in place.
const getLiveQuotes = async (input: ReturnType<typeof draft>) => (await import('./quotes')).getLiveQuotes(input)
const getPriceCheck = async (country: string, kg: number, changes?: Record<string, number>, percents?: Record<string, number>) => (await import('./quotes')).getPriceCheck('DK', country, kg, changes, percents)

// A product of another carrier, for the price check. `servicePoint` marks a pickup point product.
function productOf(carrier: { code: string; name: string }, code: string, receiver: string, servicePoint = false): ShipmondoProduct {
  return { ...product(code, receiver), carrier: { id: 0, ...carrier }, service_point_available: servicePoint, service_point_required: servicePoint }
}
const POSTNORD = { code: 'pdk', name: 'PostNord' }
const GLS = { code: 'gls', name: 'GLS' }
const BRING = { code: 'bring', name: 'Bring' }

function product(code: string, receiver: string, customs = false): ShipmondoProduct {
  return {
    code,
    id: 0,
    name: code,
    available: true,
    own_agreement_available: true,
    customs_declaration_required: customs,
    service_point_available: false,
    service_point_required: false,
    sender_country_code: 'DK',
    receiver_country_code: receiver,
    expected_transit_time: null,
    required_fields: null,
    optional_fields: null,
    required_parcel_fields: null,
    optional_parcel_fields: null,
    carrier: { id: 0, code: 'gls', name: 'GLS' },
    available_services: [],
    required_services: [],
    weight_intervals: [],
  }
}

const address = (country: string) => ({ fullName: 'Anna Jensen', address1: 'Gl. Kongevej 163', postalCode: '1850', city: 'Frederiksberg C', country, email: 'anna@example.dk', phone: '+45 33257725' })
const draft = (country: string, kg: number, box: { length: number; width: number; height: number }, over: Record<string, unknown> = {}) => ({
  originCountry: 'DK',
  originPostalCode: '1850',
  destinationCountry: country,
  destinationPostalCode: '10115',
  carrierName: 'GLS',
  deliveryLocation: 'home' as const,
  sender: address('DK'),
  recipient: address(country),
  parcels: [{ id: 'parcel-1', weight: kg, ...box }],
  ...over,
})
const SMALL = { length: 30, width: 20, height: 8 }
const LARGE = { length: 60, width: 45, height: 35 }

beforeEach(() => {
  listProducts.mockReset()
  post.mockReset()
})

describe('live prices for a parcel abroad', () => {
  it('charges the price list, not Shipmondo\'s price plus a markup (Germany, 1 kg: was 279, is 214)', async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DE')])
    // Shipmondo's own price for the same parcel. It is not what the customer pays.
    post.mockResolvedValue([{ carrier_code: 'gls', description: 'GLS', product_code: 'GLSDK_HD', service_codes: null, price: 131.25, price_before_vat: 105, currency_code: 'DKK' }])
    const [quote] = await getLiveQuotes(draft('DE', 1, SMALL))
    expect(quote.customerPrice).toBe(214)
    expect(quote.metadata.priceList).toEqual({ area: 'abroad', zone: 'europe1', maxWeight: 1 })
    expect(quote.metadata.offPriceList).toBeUndefined()
  })

  it("charges the location's own abroad price when the tablet sends its list", async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'GL', true)])
    post.mockResolvedValue([])
    const own = [{ maxWeight: 1, prices: { europe1: 214, europe2: 267, norway_switzerland_liechtenstein: 467, rest_of_world: 511, faroe_islands: 484, greenland: 450 } }]
    const [quote] = await getLiveQuotes(draft('GL', 1, SMALL, { locationAbroadRates: own }))
    expect(quote.customerPrice).toBe(450)
    expect(quote.metadata.priceList).toEqual({ area: 'abroad', zone: 'greenland', maxWeight: 1 })
    // Greenland is outside the EU's customs area: Shipmondo's product asks for customs details.
    expect(quote.metadata.requiresCustoms).toBe(true)
  })

  it('asks Shipmondo for the products of the country the customer chose', async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'GL', true)])
    post.mockResolvedValue([])
    await getLiveQuotes(draft('GL', 1, SMALL))
    expect(listProducts).toHaveBeenCalledWith('GL')
  })

  it('still charges the Denmark price list inside Denmark', async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DK')])
    post.mockResolvedValue([])
    const [quote] = await getLiveQuotes(draft('DK', 1, SMALL))
    expect(quote.customerPrice).toBe(119)
    expect(quote.metadata.priceList).toEqual({ area: 'denmark', maxWeight: 1 })
  })

  it("uses the carrier's price plus the markup only for a parcel the price list has no price for", async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DE')])
    post.mockResolvedValue([{ carrier_code: 'gls', description: 'GLS', product_code: 'GLSDK_HD', service_codes: null, price: 600, price_before_vat: 480, currency_code: 'DKK' }])
    // 35 kg: heavier than the abroad list's heaviest class (20 kg).
    const [quote] = await getLiveQuotes(draft('DE', 35, LARGE))
    expect(quote.customerPrice).toBe(780)
    expect(quote.metadata.offPriceList).toBe(true)
    expect(quote.metadata.priceList).toBeUndefined()
  })
})

describe('live prices from the shared price list (app 1.14.0 and later)', () => {
  const shared = { priceList: 'shared' as const }

  it('charges the shared list, the same for every shop, in whole kroner', async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DK')])
    post.mockResolvedValue([])
    // A location list sent along by mistake changes nothing.
    const [quote] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, locationRates: [{ maxWeight: 1, service_point: 59, home: 79 }] }))
    // 112,50 on the sheet.
    expect(quote.customerPrice).toBe(113)
    expect(quote.metadata.priceList).toEqual({ area: 'denmark', maxWeight: 1, shared: true })
  })

  it('charges business like home, and books the business product', async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DE'), product('GLSDK_EBP', 'DE')])
    post.mockResolvedValue([])
    const [home] = await getLiveQuotes(draft('DE', 5, { length: 40, width: 30, height: 20 }, shared))
    expect(home.customerPrice).toBe(203)
    expect(home.metadata.priceList).toEqual({ area: 'abroad', maxWeight: 5, shared: true })
    const [business] = await getLiveQuotes(draft('DE', 5, { length: 40, width: 30, height: 20 }, { ...shared, deliveryLocation: 'business' as const }))
    expect(business.productCode).toBe('GLSDK_EBP')
    expect(business.customerPrice).toBe(203)
  })

  it("charges the shop's own price where the shop has changed one", async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DK')])
    post.mockResolvedValue([])
    const [changed] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, priceChanges: { 'denmark|home|1': 99 } }))
    expect(changed.customerPrice).toBe(99)
    // Another weight class keeps the standard price.
    const [standard] = await getLiveQuotes(draft('DK', 2, { length: 32, width: 25, height: 12 }, { ...shared, priceChanges: { 'denmark|home|1': 99 } }))
    expect(standard.customerPrice).toBe(133)
  })

  it("adds the shop's percent for a carrier that is not PostNord (app 1.15.0 and later)", async () => {
    post.mockResolvedValue([])
    const percents = { DAO: 10, Bring: 10, GLS: 10 }
    listProducts.mockResolvedValue([product('GLSDK_HD', 'DK')])
    const [gls] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, carrierPercent: percents }))
    // 113 + 10 % = 124,30.
    expect(gls.customerPrice).toBe(124)
    expect(gls.metadata.priceList).toEqual({ area: 'denmark', maxWeight: 1, shared: true, percent: 10 })
    // On the shop's own price too: 99 + 10 % = 108,90.
    const [own] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, carrierPercent: percents, priceChanges: { 'denmark|home|1': 99 } }))
    expect(own.customerPrice).toBe(109)
    // 0 is the PostNord price.
    const [same] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, carrierPercent: { GLS: 0 } }))
    expect(same.customerPrice).toBe(113)
    // PostNord itself is the price list.
    listProducts.mockResolvedValue([productOf(POSTNORD, 'PDK_MH', 'DK')])
    const [postnord] = await getLiveQuotes(draft('DK', 1, SMALL, { ...shared, carrierName: 'PostNord', carrierPercent: percents }))
    expect(postnord.customerPrice).toBe(113)
    expect(postnord.metadata.priceList).toEqual({ area: 'denmark', maxWeight: 1, shared: true })
  })

  it('gives no price for a pickup point outside Denmark, not even the carrier\'s own price', async () => {
    const pickup = { ...product('GLSDK_SD', 'DE'), service_point_available: true, service_point_required: true }
    listProducts.mockResolvedValue([pickup])
    post.mockResolvedValue([{ carrier_code: 'gls', description: 'GLS', product_code: 'GLSDK_SD', service_codes: null, price: 60, price_before_vat: 48, currency_code: 'DKK' }])
    expect(await getLiveQuotes(draft('DE', 1, SMALL, { ...shared, deliveryLocation: 'service_point' as const }))).toEqual([])
    // An older app version, which does not ask for the shared list, is priced as before.
    const [older] = await getLiveQuotes(draft('DE', 1, SMALL, { deliveryLocation: 'service_point' as const }))
    expect(older.customerPrice).toBe(214)
  })

  it("uses the carrier's price plus the markup for a parcel the shared list has no price for", async () => {
    listProducts.mockResolvedValue([product('GLSDK_HD', 'US', true)])
    post.mockResolvedValue([{ carrier_code: 'gls', description: 'GLS', product_code: 'GLSDK_HD', service_codes: null, price: 1000, price_before_vat: 800, currency_code: 'DKK' }])
    // 35 kg to the USA: the list stops at 20 kg there.
    const [quote] = await getLiveQuotes(draft('US', 35, LARGE, shared))
    expect(quote.customerPrice).toBe(1300)
    expect(quote.metadata.offPriceList).toBe(true)
    expect(quote.metadata.priceList).toBeUndefined()
  })
})

describe('the price check with a Shipmondo account', () => {
  it('lists only the carriers and delivery choices that have a product for the country', async () => {
    // Germany: PostNord has a pickup point, a home and a business product, GLS only home. Bring
    // and dao have nothing there. The pickup point is not sold outside Denmark.
    listProducts.mockResolvedValue([productOf(POSTNORD, 'PDK_MC', 'DE', true), productOf(POSTNORD, 'PDK_MH', 'DE'), productOf(POSTNORD, 'PDK_BP', 'DE'), productOf(GLS, 'GLSDK_HD', 'DE')])
    const result = await getPriceCheck('DE', 5)
    expect(listProducts).toHaveBeenCalledWith('DE')
    expect(result.options).toEqual([
      { carrier: 'PostNord', deliveryLocation: 'home', price: 203, maxWeight: 5 },
      { carrier: 'PostNord', deliveryLocation: 'business', price: 203, maxWeight: 5 },
      { carrier: 'GLS', deliveryLocation: 'home', price: 203, maxWeight: 5 },
    ])
    // With the shop's own price for that weight class.
    const own = await getPriceCheck('DE', 5, { 'benelux_poland_germany_france|home|5': 189 })
    expect(own.options.map((o) => o.price)).toEqual([189, 189, 189])
  })

  it('offers dao inside Denmark although Shipmondo does not list its drop-off products', async () => {
    listProducts.mockResolvedValue([productOf(BRING, 'BRI_PP', 'DK', true), productOf(BRING, 'BRI_HDP', 'DK')])
    const result = await getPriceCheck('DK', 1)
    expect(result.options).toEqual([
      { carrier: 'DAO', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'DAO', deliveryLocation: 'home', price: 113, maxWeight: 1 },
      { carrier: 'Bring', deliveryLocation: 'service_point', price: 83, maxWeight: 1 },
      { carrier: 'Bring', deliveryLocation: 'home', price: 113, maxWeight: 1 },
    ])
  })

  it('offers the same choices the price request then accepts', async () => {
    const products = [productOf(POSTNORD, 'PDK_MH', 'NO'), productOf(GLS, 'GLSDK_SD', 'NO', true)]
    listProducts.mockResolvedValue(products)
    post.mockResolvedValue([])
    const { options } = await getPriceCheck('NO', 2)
    expect(options.map((o) => `${o.carrier} ${o.deliveryLocation} ${o.price}`)).toEqual(['PostNord home 465'])
    for (const option of options) {
      const [quote] = await getLiveQuotes(draft('NO', 2, { length: 32, width: 25, height: 12 }, { carrierName: option.carrier, deliveryLocation: option.deliveryLocation, priceList: 'shared' as const }))
      expect(quote.customerPrice).toBe(option.price)
    }
    // And a choice that was not offered gets no price there either: GLS has no home product to
    // Norway, and its pickup point product is not sold outside Denmark.
    expect(await getLiveQuotes(draft('NO', 2, { length: 32, width: 25, height: 12 }, { carrierName: 'GLS', deliveryLocation: 'home' as const, priceList: 'shared' as const }))).toEqual([])
    expect(await getLiveQuotes(draft('NO', 2, { length: 32, width: 25, height: 12 }, { carrierName: 'GLS', deliveryLocation: 'service_point' as const, priceList: 'shared' as const }))).toEqual([])
  })

  it('says that no carrier delivers when Shipmondo has no product for the country', async () => {
    listProducts.mockResolvedValue([])
    expect(await getPriceCheck('BR', 2)).toEqual({ options: [], reason: 'no_carrier' })
  })
})
