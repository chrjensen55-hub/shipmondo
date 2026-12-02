import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShipmentDraft, ShippingQuote } from '@/lib/types'

// The booking route and the agreement check with Shipmondo itself replaced by stand-ins, to see
// what happens on an account that has no own agreement with a carrier (Pak og Send Borups Allé and
// dao, 2 Dec 2026). Nothing is sent to Shipmondo.

const NO_OWN = 'Own agreement Customer number has not been found for shipping agent dao, sender country DK, receiver country DK, product code DAO_STH'

const createShipment = vi.fn()
const post = vi.fn()

vi.mock('@/lib/shipmondo/shipments', () => ({ createShipment: (...args: unknown[]) => createShipment(...args) }))
vi.mock('@/lib/shipmondo/quotes', () => ({
  // As the real price list does: the location's choice when there is one, otherwise what
  // Shipmondo's product list says (dao's drop-off products are listed as "own agreement").
  getLiveQuotes: async (draft: Pick<ShipmentDraft, 'ownAgreement'>): Promise<ShippingQuote[]> => [
    { id: 'dao-DAO_STH', carrier: 'dao', serviceName: 'daoHOME (drop-off)', productCode: 'DAO_STH', serviceCodes: ['EMAIL_NT'], purchasePrice: 119, customerPrice: 119, currency: 'DKK', estimatedDelivery: '1-2 days', metadata: { source: 'shipmondo', chargeableWeight: 1, requiresCustoms: false, ownAgreement: draft.ownAgreement ?? true } },
  ],
}))
vi.mock('@/lib/shipmondo/client', () => ({
  ShipmondoClient: { create: async () => ({ isConfigured: () => true, post: (...args: unknown[]) => post(...args) }) },
}))

const address = (over: Record<string, unknown> = {}) => ({ fullName: 'Anna Jensen', company: '', address1: 'Borups Allé 1', address2: '', postalCode: '2200', city: 'København N', country: 'DK', email: 'anna@example.dk', phone: '+45 33257725', ...over })
const booking = (over: Record<string, unknown> = {}) => ({
  originCountry: 'DK',
  originPostalCode: '2200',
  destinationCountry: 'DK',
  destinationPostalCode: '2730',
  carrierName: 'DAO',
  deliveryLocation: 'home',
  sender: address(),
  recipient: address({ fullName: 'Mette Hansen', address1: 'Herlev Hovedgade 100', postalCode: '2730', city: 'Herlev' }),
  parcels: [{ id: 'parcel-1', weight: 1, length: 30, width: 20, height: 8 }],
  contentsType: 'GOODS',
  items: [],
  selectedQuoteId: 'dao-DAO_STH',
  confirmation: true,
  idempotencyKey: `test-${Math.random().toString(36).slice(2)}-key`,
  ...over,
})
const request = (path: string, body?: unknown, appVersion = '1.11.1') =>
  new Request(`http://localhost${path}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-location-id': 'borups-alle', 'x-app-version': appVersion }, body: body ? JSON.stringify(body) : undefined })

// An account without its own dao agreement: Shipmondo refuses an own-agreement booking.
const accountWithoutOwnAgreement = async (_draft: unknown, options: { ownAgreement?: boolean }) => {
  if (options.ownAgreement) throw new Error(NO_OWN)
  return { id: 77, pkg_no: '00370700000000000077' }
}

let warnings: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.stubEnv('SHIPMONDO_MOCK_MODE', 'false')
  createShipment.mockReset()
  post.mockReset()
  warnings = vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('POST /api/shipments on an account without an own agreement', () => {
  it("books on Shipmondo's agreement when the tablet has made no choice (app versions before 1.12.0)", async () => {
    createShipment.mockImplementation(accountWithoutOwnAgreement)
    const { POST } = await import('@/app/api/shipments/route')
    const res = await POST(request('/api/shipments', booking()))
    expect(res.status).toBe(201)
    expect((await res.json()).data.shipmentId).toBe(77)
    expect(createShipment.mock.calls.map(([, options]) => options.ownAgreement)).toEqual([true, false])
    const logged = warnings.mock.calls.map((call: unknown[]) => call.join(' ')).join('\n')
    expect(logged).toContain("booked on Shipmondo's agreement instead")
    expect(logged).toContain('borups-alle')
    expect(logged).not.toContain('Anna')
  })

  it("books on Shipmondo's agreement at the first try when the location switched Own agreement off", async () => {
    createShipment.mockImplementation(accountWithoutOwnAgreement)
    const { POST } = await import('@/app/api/shipments/route')
    const res = await POST(request('/api/shipments', booking({ ownAgreement: false }), '1.12.0'))
    expect(res.status).toBe(201)
    expect(createShipment.mock.calls.map(([, options]) => options.ownAgreement)).toEqual([false])
  })

  it('says what to switch off when the location chose Own agreement but has none', async () => {
    createShipment.mockImplementation(accountWithoutOwnAgreement)
    const { POST } = await import('@/app/api/shipments/route')
    const res = await POST(request('/api/shipments', booking({ ownAgreement: true }), '1.12.0'))
    expect(res.status).toBe(409)
    const { error } = await res.json()
    expect(error.code).toBe('NO_OWN_AGREEMENT')
    expect(error.message).toBe('This location has no own agreement with DAO in Shipmondo. Turn off "Own agreement" for DAO in Admin → Settings → Location and try again.')
    // The choice made in the app is not changed behind the shop's back.
    expect(createShipment).toHaveBeenCalledTimes(1)
  })

  it('books on the own agreement when the location has one and chose it', async () => {
    createShipment.mockResolvedValue({ id: 78, pkg_no: '00370700000000000078' })
    const { POST } = await import('@/app/api/shipments/route')
    const res = await POST(request('/api/shipments', booking({ ownAgreement: true }), '1.12.0'))
    expect(res.status).toBe(201)
    expect(createShipment.mock.calls.map(([, options]) => options.ownAgreement)).toEqual([true])
  })

  it('still reports any other refusal from the carrier as it is', async () => {
    createShipment.mockRejectedValue(new Error('Receiver postal code is invalid'))
    const { POST } = await import('@/app/api/shipments/route')
    const res = await POST(request('/api/shipments', booking()))
    expect(res.status).toBe(502)
    expect((await res.json()).error).toEqual({ code: 'BOOKING_FAILED', message: 'Receiver postal code is invalid' })
    expect(createShipment).toHaveBeenCalledTimes(1)
  })
})

describe('GET /api/agreements', () => {
  it('tells per carrier what Shipmondo says, from test prices that book nothing', async () => {
    // This account: an own agreement with GLS only; dao, Bring and PostNord on Shipmondo's agreement.
    post.mockImplementation(async (path: string, body: { product_code: string; own_agreement: boolean }) => {
      expect(path).toBe('/shipments/quote')
      if (body.own_agreement && body.product_code !== 'GLSDK_HD') throw new Error(`Not possible to calculate price. (${NO_OWN})`)
      if (body.product_code === 'PDK_MH' && !body.own_agreement) throw new Error('Shipmondo is busy')
      return { price: 53.14 }
    })
    const { GET } = await import('@/app/api/agreements/route')
    const res = await GET(request('/api/agreements'))
    expect(res.status).toBe(200)
    expect((await res.json()).data.carriers).toEqual({
      DAO: { own: false, shipmondo: true },
      Bring: { own: false, shipmondo: true },
      // An answer that says nothing about the agreement is reported as unknown, not as "no".
      PostNord: { own: false, shipmondo: null },
      GLS: { own: true, shipmondo: true },
    })
    expect(post).toHaveBeenCalledTimes(8)
  })

  it('asks nothing when the server runs on sample prices', async () => {
    vi.stubEnv('SHIPMONDO_MOCK_MODE', 'true')
    const { GET } = await import('@/app/api/agreements/route')
    const res = await GET(request('/api/agreements'))
    expect((await res.json()).data.carriers.DAO).toEqual({ own: null, shipmondo: null })
    expect(post).not.toHaveBeenCalled()
  })
})
