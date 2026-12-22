import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as quotes } from '@/app/api/quotes/route'
import { POST as shipments } from '@/app/api/shipments/route'
import { POST as priceCheck } from '@/app/api/price-check/route'

// The price and booking routes as the tablet app calls them, with sample prices instead of
// Shipmondo (SHIPMONDO_MOCK_MODE), so nothing is booked.

const address = (over: Record<string, unknown> = {}) => ({ fullName: 'Anna Jensen', company: '', address1: 'Gl. Kongevej 163', address2: '', postalCode: '1850', city: 'Frederiksberg C', country: 'DK', email: 'anna@example.dk', phone: '+45 33257725', ...over })
const draft = (over: Record<string, unknown> = {}) => ({
  originCountry: 'DK',
  originPostalCode: '1850',
  destinationCountry: 'DK',
  destinationPostalCode: '2730',
  carrierName: 'GLS',
  deliveryLocation: 'home',
  sender: address(),
  recipient: address({ fullName: 'Mette Hansen', address1: 'Herlev Hovedgade 100', postalCode: '2730', city: 'Herlev' }),
  parcels: [{ id: 'parcel-1', weight: 1, length: 30, width: 20, height: 8 }],
  contentsType: 'GOODS',
  items: [] as unknown[],
  ...over,
})
// The empty line the customs step adds when it opens.
const blankCustomsLine = { id: 'item-1', description: '', quantity: 1, unitValue: 0, currency: 'DKK', weight: 1, originCountry: 'DK', hsCode: '' }

const post = (path: string, body: unknown) => new Request(`http://localhost${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-location-id': 'lyngby', 'x-app-version': '1.11.0' }, body: typeof body === 'string' ? body : JSON.stringify(body) })

let warnings: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.stubEnv('SHIPMONDO_MOCK_MODE', 'true')
  vi.stubEnv('SHIPMONDO_API_BASE_URL', 'https://sandbox.example/api')
  vi.stubEnv('SHIPMONDO_API_USERNAME', 'user')
  vi.stubEnv('SHIPMONDO_API_KEY', 'key')
  warnings = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('POST /api/quotes', () => {
  it('gives a price for an ordinary parcel', async () => {
    const res = await quotes(post('/api/quotes', draft()))
    expect(res.status).toBe(200)
    expect((await res.json()).data[0].carrier).toBe('GLS')
  })

  it('gives a price although an empty customs line was left behind (the step-5 bug)', async () => {
    const res = await quotes(post('/api/quotes', draft({ items: [blankCustomsLine] })))
    expect(res.status).toBe(200)
  })

  it('gives a price when a space was typed after the e-mail address', async () => {
    const res = await quotes(post('/api/quotes', draft({ sender: address({ email: 'anna@example.dk ' }) })))
    expect(res.status).toBe(200)
  })

  it('names the wrong field instead of "please check the shipment details"', async () => {
    const res = await quotes(post('/api/quotes', draft({ sender: address({ email: 'ingen' }) })))
    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('INVALID_REQUEST')
    expect(error.message).toBe('Sender: the e-mail is not a valid e-mail address (example: name@mail.dk).')
    expect(error.fields).toEqual([{ path: 'sender.email', problem: 'invalid' }])
  })

  it('writes the reason to the server log, without anything the customer typed', async () => {
    await quotes(post('/api/quotes', draft({ sender: address({ email: 'ingen' }) })))
    const logged = warnings.mock.calls.map((call: unknown[]) => call.join(' ')).join('\n')
    expect(logged).toContain('sender.email')
    expect(logged).toContain('lyngby')
    expect(logged).toContain('1.11.0')
    expect(logged).not.toContain('ingen')
    expect(logged).not.toContain('Anna')
  })

  it('refuses the registered letter, which PostNord no longer sells', async () => {
    const res = await quotes(post('/api/quotes', draft({ carrierName: 'PostNord', destinationCountry: 'SE', registeredLetter: true })))
    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('REGISTERED_LETTER_DISCONTINUED')
    expect(error.message).toContain('no longer offers the registered letter')
  })

  it('answers plainly when the request cannot be read', async () => {
    const res = await quotes(post('/api/quotes', '{not json'))
    expect(res.status).toBe(400)
    expect((await res.json()).error.message).toBe('The request could not be read. Tap Refresh in the menu and start again.')
  })
})

// Parcels abroad: the customer pays the abroad price list's own price for the recipient's country
// ("POSTPAKKER UDLAND 2026"), or the location's own price when the tablet sends its list.
describe('POST /api/quotes for a parcel abroad', () => {
  const BOX: Record<number, { length: number; width: number; height: number }> = { 1: { length: 30, width: 20, height: 8 }, 2: { length: 32, width: 25, height: 12 }, 5: { length: 40, width: 30, height: 20 }, 10: { length: 45, width: 35, height: 25 }, 15: { length: 50, width: 40, height: 30 }, 20: { length: 50, width: 40, height: 30 }, 35: { length: 60, width: 45, height: 35 } }
  const abroad = (country: string, kg: number, over: Record<string, unknown> = {}) =>
    draft({ destinationCountry: country, destinationPostalCode: '10115', recipient: address({ fullName: 'Max Mustermann', address1: 'Unter den Linden 1', postalCode: '10115', city: 'Berlin', country }), parcels: [{ id: 'parcel-1', weight: kg, ...BOX[kg] }], ...over })
  const quoteFor = async (body: unknown) => {
    const res = await quotes(post('/api/quotes', body))
    return { status: res.status, body: await res.json() }
  }
  const priceFor = async (body: unknown) => (await quoteFor(body)).body.data[0].customerPrice
  // The abroad price list as a tablet sends it, with one price changed by the location.
  const LIST = [
    { maxWeight: 1, prices: { europe1: 214, europe2: 267, norway_switzerland_liechtenstein: 467, rest_of_world: 511, faroe_islands: 484, greenland: 487 } },
    { maxWeight: 2, prices: { europe1: 259, europe2: 298, norway_switzerland_liechtenstein: 510, rest_of_world: 625, faroe_islands: 512, greenland: 590 } },
    { maxWeight: 5, prices: { europe1: 389, europe2: 425, norway_switzerland_liechtenstein: 625, rest_of_world: 783, faroe_islands: 553, greenland: 736 } },
    { maxWeight: 10, prices: { europe1: 503, europe2: 558, norway_switzerland_liechtenstein: 758, rest_of_world: 1149, faroe_islands: 752, greenland: 1154 } },
    { maxWeight: 15, prices: { europe1: 598, europe2: 720, norway_switzerland_liechtenstein: 920, rest_of_world: 1605, faroe_islands: 1000, greenland: 1628 } },
    { maxWeight: 20, prices: { europe1: 773, europe2: 892, norway_switzerland_liechtenstein: 1092, rest_of_world: 2060, faroe_islands: 1147, greenland: 2134 } },
  ]
  const ownList = (weightIndex: number, zone: string, price: number) => LIST.map((bracket, i) => (i === weightIndex ? { ...bracket, prices: { ...bracket.prices, [zone]: price } } : bracket))

  it('charges exactly the price list, with nothing added (before: the list price plus a markup)', async () => {
    expect(await priceFor(abroad('DE', 1))).toBe(214)
    expect(await priceFor(abroad('DE', 2))).toBe(259)
    expect(await priceFor(abroad('DE', 5))).toBe(389)
    expect(await priceFor(abroad('GR', 5))).toBe(425)
    expect(await priceFor(abroad('NO', 10))).toBe(758)
    expect(await priceFor(abroad('US', 20))).toBe(2060)
    expect(await priceFor(abroad('FO', 15))).toBe(1000)
  })

  it('gives a price for Greenland', async () => {
    const { status, body } = await quoteFor(abroad('GL', 1))
    expect(status).toBe(200)
    expect(body.data[0].customerPrice).toBe(487)
    expect(body.data[0].metadata.priceList).toEqual({ area: 'abroad', zone: 'greenland', maxWeight: 1 })
  })

  it('says which zone and weight class the price came from, for the review step', async () => {
    expect((await quoteFor(abroad('DE', 5))).body.data[0].metadata.priceList).toEqual({ area: 'abroad', zone: 'europe1', maxWeight: 5 })
    expect((await quoteFor(draft())).body.data[0].metadata.priceList).toEqual({ area: 'denmark', maxWeight: 1 })
  })

  it("charges the location's own abroad price when the tablet sends its list", async () => {
    expect(await priceFor(abroad('DE', 5, { locationAbroadRates: ownList(2, 'europe1', 311) }))).toBe(311)
    expect(await priceFor(abroad('GL', 1, { locationAbroadRates: ownList(0, 'greenland', 450) }))).toBe(450)
    // The same list, another country and weight: the printed price.
    expect(await priceFor(abroad('NO', 10, { locationAbroadRates: ownList(2, 'europe1', 311) }))).toBe(758)
  })

  it('uses the default abroad list for an app version that sends none', async () => {
    const body = abroad('DE', 5)
    expect('locationAbroadRates' in body).toBe(false)
    expect(await priceFor(body)).toBe(389)
  })

  it('still charges the Denmark price list inside Denmark', async () => {
    expect(await priceFor(draft())).toBe(119)
    expect(await priceFor(draft({ locationRates: [{ maxWeight: 1, service_point: 59, home: 79 }, { maxWeight: 2, service_point: 74, home: 98 }, { maxWeight: 5, service_point: 109, home: 129 }], parcels: [{ id: 'parcel-1', weight: 2, ...BOX[2] }] }))).toBe(98)
  })

  it('refuses an abroad list with an empty price, and says where to correct it', async () => {
    const { status, body } = await quoteFor(abroad('DE', 5, { locationAbroadRates: ownList(2, 'europe1', 0) }))
    expect(status).toBe(400)
    expect(body.error.message).toBe("This location's price list has an empty or wrong price. Correct it in Admin → Settings → Location.")
  })

  it('never lets the abroad list stop a parcel inside Denmark', async () => {
    const { status, body } = await quoteFor(draft({ locationAbroadRates: ownList(2, 'europe1', 0) }))
    expect(status).toBe(200)
    expect(body.data[0].customerPrice).toBe(119)
  })

  it('marks a parcel heavier than the abroad list as not on the price list', async () => {
    const { status, body } = await quoteFor(abroad('DE', 35))
    expect(status).toBe(200)
    expect(body.data[0].metadata.offPriceList).toBe(true)
    expect(body.data[0].metadata.priceList).toBeUndefined()
  })
})

describe('POST /api/shipments', () => {
  const booking = (over: Record<string, unknown> = {}) => ({ ...draft(), selectedQuoteId: 'quote-gls', confirmation: true, idempotencyKey: `test-${Math.random().toString(36).slice(2)}-key`, ...over })

  it('books an ordinary parcel', async () => {
    const res = await shipments(post('/api/shipments', booking()))
    expect(res.status).toBe(201)
    expect((await res.json()).data.reference).toMatch(/^PS-\d+$/)
  })

  it('books a parcel inside Denmark although an empty customs line was left behind', async () => {
    const res = await shipments(post('/api/shipments', booking({ items: [blankCustomsLine] })))
    expect(res.status).toBe(201)
  })

  it('names the wrong field', async () => {
    const res = await shipments(post('/api/shipments', booking({ recipient: address({ phone: '+45 1' }) })))
    expect(res.status).toBe(400)
    expect((await res.json()).error.message).toBe('Recipient: the phone number is too short.')
  })

  it('refuses the registered letter', async () => {
    const res = await shipments(post('/api/shipments', booking({ registeredLetter: true })))
    expect(res.status).toBe(400)
    expect((await res.json()).error.code).toBe('REGISTERED_LETTER_DISCONTINUED')
  })

  it('books a parcel to Greenland', async () => {
    const greenland = { destinationCountry: 'GL', destinationPostalCode: '3900', recipient: address({ fullName: 'Aqqaluk Petersen', address1: 'Aqqusinersuaq 1', postalCode: '3900', city: 'Nuuk', country: 'GL', phone: '+299 321000' }) }
    const res = await shipments(post('/api/shipments', booking(greenland)))
    expect(res.status).toBe(201)
    expect((await res.json()).data.reference).toMatch(/^PS-\d+$/)
  })
})

describe('POST /api/price-check', () => {
  it('gives the price of every carrier for a country and a weight', async () => {
    const res = await priceCheck(post('/api/price-check', { originCountry: 'DK', destinationCountry: 'DK', weight: 1 }))
    expect(res.status).toBe(200)
    const { options } = (await res.json()).data
    expect(options.length).toBe(10)
    expect(options[0]).toEqual({ carrier: 'DAO', deliveryLocation: 'service_point', price: 83, maxWeight: 1 })
    // No price has øre.
    expect(options.every((o: { price: number }) => Number.isInteger(o.price))).toBe(true)
  })

  it('shows the price the customer is then charged', async () => {
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'DE', weight: 5 }))
    const option = (await res.json()).data.options.find((o: { carrier: string; deliveryLocation: string }) => o.carrier === 'GLS' && o.deliveryLocation === 'home')
    const quoted = await quotes(post('/api/quotes', draft({ destinationCountry: 'DE', destinationPostalCode: '10115', recipient: address({ country: 'DE', postalCode: '10115', city: 'Berlin' }), parcels: [{ id: 'parcel-1', weight: 5, length: 40, width: 30, height: 20 }], priceList: 'shared' })))
    expect(quoted.status).toBe(200)
    const [quote] = (await quoted.json()).data
    expect(option.price).toBe(203)
    expect(quote.customerPrice).toBe(option.price)
  })

  it('shows no pickup point outside Denmark, and the same price for home and business', async () => {
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'SE', weight: 1 }))
    const { options } = (await res.json()).data
    expect(options.some((o: { deliveryLocation: string }) => o.deliveryLocation === 'service_point')).toBe(false)
    expect([...new Set(options.map((o: { price: number }) => o.price))]).toEqual([238])
    // A price request for a pickup point abroad gets no price.
    const quoted = await quotes(post('/api/quotes', draft({ destinationCountry: 'SE', destinationPostalCode: '11120', deliveryLocation: 'service_point', recipient: address({ country: 'SE', postalCode: '11120', city: 'Stockholm' }), priceList: 'shared' })))
    expect((await quoted.json()).data).toEqual([])
  })

  it("uses the prices the shop has changed, in the price check and in the price", async () => {
    const priceChanges = { 'denmark|home|1': 99 }
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'DK', weight: 1, priceChanges }))
    const { options } = (await res.json()).data
    expect(options.find((o: { carrier: string; deliveryLocation: string }) => o.carrier === 'GLS' && o.deliveryLocation === 'home').price).toBe(99)
    expect(options.find((o: { carrier: string; deliveryLocation: string }) => o.carrier === 'GLS' && o.deliveryLocation === 'service_point').price).toBe(83)
    const quoted = await quotes(post('/api/quotes', draft({ priceList: 'shared', priceChanges })))
    expect((await quoted.json()).data[0].customerPrice).toBe(99)
    // A price with øre is refused, with the reason.
    const refused = await quotes(post('/api/quotes', draft({ priceList: 'shared', priceChanges: { 'denmark|home|1': 99.5 } })))
    expect(refused.status).toBe(400)
    expect((await refused.json()).error.message).toContain('own prices')
  })

  it("adds the shop's percent per carrier, in the price check and in the price", async () => {
    const carrierPercent = { DAO: 10, Bring: 10, GLS: 10 }
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'DK', weight: 1, carrierPercent }))
    const { options } = (await res.json()).data
    const price = (carrier: string, deliveryLocation: string) => options.find((o: { carrier: string; deliveryLocation: string }) => o.carrier === carrier && o.deliveryLocation === deliveryLocation).price
    expect([price('PostNord', 'service_point'), price('PostNord', 'home')]).toEqual([83, 113])
    expect([price('GLS', 'service_point'), price('GLS', 'home'), price('DAO', 'home'), price('Bring', 'home')]).toEqual([91, 124, 124, 124])
    // The price for the chosen carrier is the same as in the price check.
    const gls = await quotes(post('/api/quotes', draft({ priceList: 'shared', carrierPercent })))
    expect((await gls.json()).data[0].customerPrice).toBe(124)
    const postnord = await quotes(post('/api/quotes', draft({ priceList: 'shared', carrierPercent, carrierName: 'PostNord' })))
    expect((await postnord.json()).data[0].customerPrice).toBe(113)
    // A tablet on version 1.14 sends no percents: every carrier costs the same.
    const older = await quotes(post('/api/quotes', draft({ priceList: 'shared' })))
    expect((await older.json()).data[0].customerPrice).toBe(113)
    // A percent that is not a number from 0 to 500 is refused, with the reason.
    const refused = await quotes(post('/api/quotes', draft({ priceList: 'shared', carrierPercent: { GLS: -5 } })))
    expect(refused.status).toBe(400)
    expect((await refused.json()).error.message).toContain('percent of a carrier')
  })

  it('says why when the price list has no price for the weight', async () => {
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'US', weight: 25 }))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ options: [], reason: 'no_price', heaviest: 20 })
  })

  it('names what is missing instead of failing', async () => {
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'DE' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.fields).toEqual([{ path: 'weight', problem: 'missing' }])
    expect(body.error.message).toBe('No weight is chosen. Choose a weight.')
  })

  it('says that Shipmondo is not set up instead of showing prices nobody can book', async () => {
    vi.stubEnv('SHIPMONDO_API_USERNAME', '')
    vi.stubEnv('SHIPMONDO_API_KEY', '')
    const res = await priceCheck(post('/api/price-check', { destinationCountry: 'DE', weight: 5 }))
    expect(res.status).toBe(503)
    expect((await res.json()).error.code).toBe('SHIPMONDO_NOT_CONFIGURED')
  })
})

describe('GET /api/price-list', () => {
  it('gives the standard price list for the location screen', async () => {
    const { GET } = await import('@/app/api/price-list/route')
    const res = await GET(new Request('http://localhost/api/price-list'))
    expect(res.status).toBe(200)
    const { sections } = (await res.json()).data
    expect(sections[0].id).toBe('denmark')
    expect(sections[0].prices.home[0]).toBe(113)
    expect(sections.length).toBe(17)
  })
})
