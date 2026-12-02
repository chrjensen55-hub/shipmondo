import { serverFault } from '@/lib/refusals'
import { ShipmondoClient } from '@/lib/shipmondo/client'
import { checkAgreements } from '@/lib/shipmondo/agreements'
import { APP_CARRIERS, type AgreementStatus, type AppCarrier } from '@/lib/agreements'

const ROUTE = '/api/agreements'

// For Admin → Settings → Location in the tablet app: what Shipmondo says about each carrier on
// this tablet's Shipmondo account. `own` is whether the account has its own agreement with the
// carrier, `shipmondo` whether the carrier can be booked on Shipmondo's agreement. Nothing is
// booked (see checkAgreements).
export async function GET(request: Request) {
  try {
    const client = await ShipmondoClient.create()
    if (!client.isConfigured()) {
      return Response.json({ error: { code: 'SHIPMONDO_NOT_CONFIGURED', message: 'Shipmondo is not set up on this tablet. Go to Admin → Settings and add the Shipmondo API credentials for this location.' } }, { status: 503 })
    }
    // With sample prices instead of Shipmondo there is nothing to ask.
    if (process.env.SHIPMONDO_MOCK_MODE === 'true') {
      const unknown = Object.fromEntries(APP_CARRIERS.map((carrier) => [carrier, { own: null, shipmondo: null }])) as Record<AppCarrier, AgreementStatus>
      return Response.json({ data: { carriers: unknown } })
    }
    return Response.json({ data: { carriers: await checkAgreements() } })
  } catch (err) {
    return serverFault(ROUTE, request, err)
  }
}
