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
