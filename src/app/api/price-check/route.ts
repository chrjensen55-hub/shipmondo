import { parsePriceCheckRequest } from '@/lib/validation'
import { refuseDetails, serverFault } from '@/lib/refusals'
import { priceCheckResult } from '@/lib/priceCheck'
import { getPriceCheck } from '@/lib/shipmondo/quotes'
import { ShipmondoClient } from '@/lib/shipmondo/client'

const ROUTE = '/api/price-check'

// The price check of the tablet app (version 1.14.0 and later): the customer chooses a country
// and a weight and sees the price of every carrier and delivery choice before typing an address.
// The prices come from the shared price list with the shop's own changes and its percent per
// carrier (PostNord's price is the list's price), the same as /api/quotes
// and /api/shipments charge, so the price shown here is the price on the review step.
export async function POST(request: Request) {
  try {
    const parsed = parsePriceCheckRequest(await request.json().catch(() => undefined))
    if (!parsed.ok) return refuseDetails(ROUTE, request, parsed.problems)
    const { originCountry, destinationCountry, weight, priceChanges, carrierPercent } = parsed.data

    const client = await ShipmondoClient.create()
    // Same answer as /api/quotes: without a Shipmondo account nothing can be booked from this
    // tablet, so no price is shown that the customer could not go on with.
    if (!client.isConfigured()) {
      return Response.json({ error: { code: 'SHIPMONDO_NOT_CONFIGURED', message: 'Shipmondo is not set up on this tablet. Go to Admin → Settings and add the Shipmondo API credentials for this location.' } }, { status: 503 })
    }
    if (process.env.SHIPMONDO_MOCK_MODE === 'true') {
      return Response.json({ data: priceCheckResult(originCountry, destinationCountry, weight, () => true, priceChanges, carrierPercent) })
    }
    try {
      return Response.json({ data: await getPriceCheck(originCountry, destinationCountry, weight, priceChanges, carrierPercent) })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not reach Shipmondo.'
      console.warn(`Refused ${ROUTE}: Shipmondo`, message)
      return Response.json({ error: { code: 'SHIPMONDO_CONNECTION_FAILED', message } }, { status: 502 })
    }
  } catch (err) {
    return serverFault(ROUTE, request, err)
  }
}
