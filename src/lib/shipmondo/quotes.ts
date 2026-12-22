import 'server-only'
import { ShipmondoClient } from './client'
import { listProducts } from './products'
import { calculateCustomerPrice, totalChargeableWeight, type PricingRule } from '@/lib/shipping'
import { listedPriceFor, priceListNote } from '@/lib/carrierRates'
import { priceCheckResult, type PriceCheckResult } from '@/lib/priceCheck'
import { pickupPointNotSold, type CarrierPercent, type PriceChanges } from '@/lib/priceList'
import type { DeliveryLocation, ShipmentDraft, ShippingQuote } from '@/lib/types'
import type { ShipmondoProduct } from './types'

// Markup for a parcel the price list has no price for (heavier than its heaviest weight class):
// applied on top of Shipmondo's real quoted price or, when a carrier can't be quoted for a route,
// on top of an interim internal estimate — see the `estimated` flag on each quote's metadata.
// A price that is on the price list is never marked up.
export const DEFAULT_PRICING_RULE: PricingRule = { percentage: 30, minimumMargin: 40, rounding: 1 }
const BASE_FEE = 75
const PER_KG_DOMESTIC = 7
const PER_KG_INTERNATIONAL = 14

const PREFERRED_PRODUCTS: Record<string, string[]> = {
  dhl_express: ['DHLE_EW', 'DHLE_ES'],
  ups: ['UPS_STANDARD', 'UPS_SAVER', 'UPS_EXPRESS'],
}

// The exact Shipmondo product for each delivery choice in the wizard (codes from Shipmondo's
// /products list): Service point books the service point product, Home the home product and
// Business (erhverv) the business product, never one in place of another. GLS business abroad is
// EuroBusinessParcel (GLSDK_EBP); GLSDK_BP is Denmark only. Bring and DAO have no business choice.
export const PRODUCTS_BY_DELIVERY: Record<string, Partial<Record<DeliveryLocation, string[]>>> = {
  pdk: { service_point: ['PDK_MC'], home: ['PDK_MH'], business: ['PDK_BP'] },
  gls: { service_point: ['GLSDK_SD'], home: ['GLSDK_HD'], business: ['GLSDK_BP', 'GLSDK_EBP'] },
  bring: { service_point: ['BRI_PP'], home: ['BRI_HDP'] },
  dao: { service_point: ['DAO_STS'], home: ['DAO_STH'] },
}

// dao has two kinds of products. The "pickup" ones (DAO_H, DAO_P: dao fetches the parcels at
// the sender) exist only on an own agreement with pickup, which no shop has. The "drop-off" ones
// (DAO_STH, DAO_STS: the parcel is handed in at a dao shop) are what the shops use. They can be
// booked on a shop's own dao agreement and on Shipmondo's agreement (checked against Shipmondo's
// carrier setup file and POST /shipments/quote, 2 Dec 2026).
// On some accounts /products does not list the drop-off products (only the slow carrier setup
// file does), so they are added here for Denmark to Denmark. They are marked as having an own
// agreement because Courier Copenhagen, the first shop, has one. A location without its own dao
// agreement switches "Own agreement" off in the app; for tablets that have not chosen, the booking
// route moves the parcel to Shipmondo's agreement by itself (src/lib/agreements.ts).
const DAO_DOMESTIC_DROPOFF_PRODUCTS: ShipmondoProduct[] = [
  {
    code: 'DAO_STH',
    id: 0,
    name: 'daoHOME (drop-off)',
    available: true,
    own_agreement_available: true,
    customs_declaration_required: false,
    service_point_available: false,
    service_point_required: false,
    sender_country_code: 'DK',
    receiver_country_code: 'DK',
    expected_transit_time: null,
    required_fields: null,
    optional_fields: null,
    required_parcel_fields: null,
    optional_parcel_fields: null,
    carrier: { id: 8, code: 'dao', name: 'dao' },
    available_services: [],
    required_services: [
      { code: 'EMAIL_NT', id: 17, name: 'E-mail notification', required_fields: 'receiver_email', optional_fields: null, own_agreement_required: false, note: 'One type of notification must be selected' },
      { code: 'SMS_NT', id: 18, name: 'SMS notification', required_fields: 'receiver_mobile', optional_fields: null, own_agreement_required: false, note: '' },
    ],
    weight_intervals: [],
  },
  {
    code: 'DAO_STS',
    id: 0,
    name: 'daoSHOP (drop-off)',
    available: true,
    own_agreement_available: true,
    customs_declaration_required: false,
    service_point_available: true,
    service_point_required: true,
    sender_country_code: 'DK',
    receiver_country_code: 'DK',
    expected_transit_time: null,
    required_fields: null,
    optional_fields: null,
    required_parcel_fields: null,
    optional_parcel_fields: null,
    carrier: { id: 8, code: 'dao', name: 'dao' },
    available_services: [],
    required_services: [
      { code: 'EMAIL_NT', id: 17, name: 'E-mail notification', required_fields: 'receiver_email', optional_fields: null, own_agreement_required: false, note: 'One type of notification must be selected' },
      { code: 'SMS_NT', id: 18, name: 'SMS notification', required_fields: 'receiver_mobile', optional_fields: null, own_agreement_required: false, note: '' },
    ],
    weight_intervals: [],
  },
]

type RawQuote = { carrier_code: string; description: string; product_code: string; service_codes: string | null; price: number; price_before_vat: number; currency_code: string }

async function fetchRealQuotes(draft: Pick<ShipmentDraft, 'originCountry' | 'originPostalCode' | 'destinationCountry' | 'destinationPostalCode' | 'sender' | 'recipient' | 'parcels'>): Promise<RawQuote[]> {
  const client = await ShipmondoClient.create()
  return client.post<RawQuote[]>('/quotes/list', {
    sender: { address1: draft.sender.address1, zipcode: draft.originPostalCode, city: draft.sender.city, country_code: draft.originCountry },
    receiver: { address1: draft.recipient.address1, zipcode: draft.destinationPostalCode, city: draft.recipient.city, country_code: draft.destinationCountry },
    parcels: draft.parcels.map((p) => ({ weight: Math.round(p.weight * 1000), quantity: 1, length: p.length, width: p.width, height: p.height })),
  })
}

export function pickProductForCarrier(products: ShipmondoProduct[], carrierCode: string, quotedCodes: Set<string>, location: DeliveryLocation, originCountry?: string): ShipmondoProduct | undefined {
  // /products also lists products that start abroad (e.g. returns into Denmark); only ones sent from the sender's country count.
  const eligible = products.filter((p) => p.carrier.code === carrierCode && p.available && (!originCountry || !p.sender_country_code || p.sender_country_code === originCountry))
  const mapped = PRODUCTS_BY_DELIVERY[carrierCode]
  if (mapped) {
    for (const code of mapped[location] ?? []) {
      const match = eligible.find((p) => p.code === code)
      if (match) return match
    }
    // A carrier with no product for this choice (e.g. Bring/DAO business) gets no quote, and
    // Business only ever books a real business product.
    if (!mapped[location] || location === 'business') return undefined
  }
  // Route without the usual product (e.g. some countries abroad): fall back to a matching product,
  // but never one that belongs to another delivery choice, so Home never books a business parcel.
  const otherChoiceCodes = new Set(Object.entries(mapped ?? {}).filter(([key]) => key !== location).flatMap(([, codes]) => codes ?? []))
  const pool = eligible.filter((p) => !otherChoiceCodes.has(p.code))
  const candidates = location === 'service_point' ? pool.filter((p) => p.service_point_available) : pool.filter((p) => !p.service_point_required)
  if (!candidates.length) return undefined
  const quoted = candidates.find((c) => quotedCodes.has(c.code))
  if (quoted) return quoted
  for (const code of PREFERRED_PRODUCTS[carrierCode] ?? []) {
    const match = candidates.find((c) => c.code === code)
    if (match) return match
  }
  return candidates[0]
}

export function requiredServiceCodes(product: ShipmondoProduct, draft: Pick<ShipmentDraft, 'recipient'>): string[] {
  const required = product.required_services
  if (!required.length) return []
  // Shipmondo marks a pick-one group with the note "One type of notification must be selected".
  // Other notes (e.g. GLS "E-mail notification is required") mean every listed service is needed:
  // GLS PrivateDelivery (GLSDK_HD) needs both SMS_NT and EMAIL_NT.
  const isChoiceGroup = required.some((s) => /one type/i.test(s.note ?? ''))
  if (isChoiceGroup) {
    const emailOption = required.find((s) => s.required_fields?.includes('receiver_email'))
    if (emailOption && draft.recipient.email) return [emailOption.code]
    const mobileOption = required.find((s) => s.required_fields?.includes('receiver_mobile'))
    if (mobileOption && draft.recipient.phone) return [mobileOption.code]
    return [required[0].code]
  }
  return required.map((s) => s.code)
}

function matchesCarrierName(productCarrierName: string, wanted?: string): boolean {
  if (!wanted) return true
  const a = productCarrierName.toLowerCase()
  const b = wanted.toLowerCase()
  return a.includes(b) || b.includes(a)
}

// The products that can be booked on this route: what Shipmondo lists for the destination country,
// without dao's pickup products and with dao's drop-off products for Denmark (see above).
async function routeProducts(originCountry: string, destinationCountry: string): Promise<ShipmondoProduct[]> {
  const rawProducts = await listProducts(destinationCountry)
  const domesticDaoRoute = originCountry === 'DK' && destinationCountry === 'DK'
  return rawProducts
    .filter((p) => !(p.carrier.code === 'dao' && (p.code === 'DAO_H' || p.code === 'DAO_P')))
    .concat(domesticDaoRoute ? DAO_DOMESTIC_DROPOFF_PRODUCTS : [])
}

const carrierCodesOf = (products: ShipmondoProduct[]) => [...new Set(products.map((p) => p.carrier.code))].filter((c) => c !== 'unspecified')

/**
 * The price check of the tablet app: for a country and a weight, the price of every carrier and
 * delivery choice the customer can go on with. A choice is listed when the shared price list has a
 * price for it and the carrier has a product for it on this route, by the same product rules the
 * quote below uses, so a choice shown here is not refused two steps later for lack of a product.
 */
export async function getPriceCheck(originCountry: string, destinationCountry: string, weightKg: number, changes?: PriceChanges, percents?: CarrierPercent): Promise<PriceCheckResult> {
  const products = await routeProducts(originCountry, destinationCountry)
  const carrierCodes = carrierCodesOf(products)
  const noQuotes = new Set<string>()
  return priceCheckResult(originCountry, destinationCountry, weightKg, (carrier, location) =>
    carrierCodes.some((code) => {
      const product = pickProductForCarrier(products, code, noQuotes, location, originCountry)
      return product !== undefined && matchesCarrierName(product.carrier.name, carrier)
    }),
    changes,
    percents,
  )
}

export async function getLiveQuotes(draft: Pick<ShipmentDraft, 'originCountry' | 'originPostalCode' | 'destinationCountry' | 'destinationPostalCode' | 'parcels' | 'sender' | 'recipient' | 'carrierName' | 'deliveryLocation' | 'locationRates' | 'locationAbroadRates' | 'priceList' | 'priceChanges' | 'carrierPercent' | 'ownAgreement'>): Promise<ShippingQuote[]> {
  // With the shared price list no carrier is sold with a pickup point outside Denmark (owner's
  // rule of 22 Dec 2026). Such a request gets no price at all, never the carrier's own price.
  if (pickupPointNotSold(draft)) return []
  const [products, rawQuotes] = await Promise.all([
    routeProducts(draft.originCountry, draft.destinationCountry),
    fetchRealQuotes(draft).catch(() => [] as RawQuote[]),
  ])
  const weight = totalChargeableWeight(draft.parcels)
  const intl = draft.destinationCountry !== draft.originCountry
  const carrierCodes = carrierCodesOf(products)
  const quotedCodes = new Set(rawQuotes.map((q) => q.product_code))

  const quotes: ShippingQuote[] = []
  for (const carrierCode of carrierCodes) {
    const product = pickProductForCarrier(products, carrierCode, quotedCodes, draft.deliveryLocation, draft.originCountry)
    if (!product) continue
    if (!matchesCarrierName(product.carrier.name, draft.carrierName)) continue
    const realQuote = rawQuotes.find((q) => q.product_code === product.code)
    const estimated = !realQuote
    // Pak & Send's own published price list is authoritative for what the customer is quoted, so
    // it takes priority over Shipmondo's live /quotes/list price. From app version 1.14.0 the list is the one price list
    // every shop uses (src/lib/priceList.ts). For older app versions it is the active location's
    // own (its standard list, or the chosen carrier's list), for Denmark and for abroad; abroad it
    // is picked by the destination country's zone. Shipmondo's price (or, failing that, a generic
    // per-kg guess) only fills in for parcels the published list has no price for (heavier than
    // the list goes for that country and delivery choice).
    // The price list's price is PostNord's; another carrier costs it plus the shop's percent.
    const listed = listedPriceFor(draft, weight, draft.carrierName ?? product.carrier.name)
    const purchasePrice = listed?.price ?? realQuote?.price ?? BASE_FEE + weight * (intl ? PER_KG_INTERNATIONAL : PER_KG_DOMESTIC)
    // A price-list price is charged to the customer exactly as published, with no markup. Until
    // 15 Dec 2026 that was only so inside Denmark: abroad the markup was added on top of the
    // published price (Germany, 1 kg: 279 instead of 214). The markup now only applies when the
    // price list has no price and the carrier's price is used.
    const customerPrice = listed ? listed.price : calculateCustomerPrice(purchasePrice, DEFAULT_PRICING_RULE)
    quotes.push({
      id: `${product.carrier.code}-${product.code}`,
      carrier: product.carrier.name,
      serviceName: product.name,
      productCode: product.code,
      serviceCodes: requiredServiceCodes(product, draft),
      purchasePrice: Math.round(purchasePrice * 100) / 100,
      customerPrice,
      currency: realQuote?.currency_code ?? 'DKK',
      estimatedDelivery: product.expected_transit_time ?? 'Contact us for delivery time',
      // The agreement the parcel is booked on: the location's choice in the app when there is one,
      // otherwise the own agreement when Shipmondo lists one for the product (src/lib/agreements.ts).
      metadata: {
        source: 'shipmondo',
        chargeableWeight: weight,
        requiresCustoms: product.customs_declaration_required,
        estimated,
        ownAgreement: draft.ownAgreement ?? product.own_agreement_available,
        // Where the price came from in the price list; the review step shows it under the price.
        ...priceListNote(listed),
      },
    })
  }
  return quotes.sort((a, b) => a.customerPrice - b.customerPrice)
}
