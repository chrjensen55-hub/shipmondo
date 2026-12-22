import { serverFault } from '@/lib/refusals'
import { priceListSections } from '@/lib/priceList'

const ROUTE = '/api/price-list'

// For Admin → Settings → Location in the tablet app (version 1.14.0 and later): the standard price
// list, section by section, so the screen can show every price and let the shop change it. The
// shop's own changes never come here; they are kept on its tablet and sent with each price request.
export async function GET(request: Request) {
  try {
    return Response.json({ data: { sections: priceListSections() } })
  } catch (err) {
    return serverFault(ROUTE, request, err)
  }
}
