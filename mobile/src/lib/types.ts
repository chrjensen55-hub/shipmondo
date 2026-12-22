import type { AbroadZone } from './abroadRates'

// Mirrors the relevant subset of src/lib/shipmondo/types.ts (ShipmondoShipment) in the web app's
// backend — this app is a client for that same API, not a second copy of the backend's types.
export type ShipmondoParty = {
  type: 'sender' | 'receiver'
  name: string
  address1: string
  postal_code: string
  city: string
  country_code: string
}

export type ShipmondoShipment = {
  id: number
  created_at: string
  carrier_code: string
  description: string
  price: string
  reference: string | null
  pkg_no: string
  external_pkg_no: string | null
  parties: ShipmondoParty[]
}

export type Address = { fullName: string; company?: string; address1: string; address2?: string; postalCode: string; city: string; country: string; state?: string; email: string; phone: string; instructions?: string }
export type Parcel = { id: string; weight: number; length: number; width: number; height: number }
export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type ShipmentItem = { id: string; description: string; quantity: number; unitValue: number; currency: string; weight: number; originCountry: string; hsCode?: string }
export type ShipmentDraft = {
  originCountry: string
  originPostalCode: string
  destinationCountry: string
  destinationPostalCode: string
  carrierName?: string
  deliveryLocation: DeliveryLocation
  sender: Address
  recipient: Address
  parcels: Parcel[]
  contentsType: 'DOCUMENTS' | 'GOODS'
  items: ShipmentItem[]
  exportReason?: string
  selectedQuoteId?: string
  // The location's choice for the chosen carrier: true books on the shop's own agreement with the
  // carrier, false on Shipmondo's. Undefined = not chosen yet (see locationRules.ts).
  ownAgreement?: boolean
  // The prices the active location has changed in the price list (see locationRules.ts).
  priceChanges?: Record<string, number>
  // What each carrier costs more than PostNord at the active location, in percent (from version
  // 1.15.0). Sent with every price and booking request; the server adds it to the price.
  carrierPercent?: Record<string, number>
}

export type ShippingQuote = {
  id: string
  carrier: string
  serviceName: string
  productCode: string
  serviceCodes: string[]
  purchasePrice: number
  customerPrice: number
  currency: string
  estimatedDelivery: string
  // `priceList` says where the price came from in the price list: the weight class, and whether
  // the parcel stays in Denmark or goes abroad. `shared` marks the one price list every shop uses.
  // `offPriceList` is true when the price list has no price for the parcel and the carrier's own
  // price was used instead.
  metadata: { source: 'mock' | 'shipmondo'; chargeableWeight: number; requiresCustoms?: boolean; estimated?: boolean; ownAgreement?: boolean; priceList?: { area: 'denmark' | 'abroad'; zone?: AbroadZone; maxWeight: number; shared?: boolean }; offPriceList?: boolean }
}

// One line of the price check: what a carrier costs for one delivery choice, for the country and
// weight that were asked. `maxWeight` is the weight class of the price list the price belongs to.
export type PriceCheckOption = { carrier: string; deliveryLocation: DeliveryLocation; price: number; maxWeight: number }
// `options` is empty when nothing can be offered. `reason` then says why: the price list has no
// price for the weight ('no_price', with the heaviest weight it does have a price for to that
// country) or no carrier delivers there ('no_carrier').
export type PriceCheckResult = { options: PriceCheckOption[]; reason?: 'no_price' | 'no_carrier'; heaviest?: number }

// One section of the standard price list, as /api/price-list sends it for the location screen: a
// country group, its weight classes and the standard price of each. null = no price (not sold at
// that weight). `service_point` is only there for Denmark; `home` is for home and business.
export type PriceListSection = { id: string; heading: string; countries: string[]; weights: number[]; prices: { service_point?: (number | null)[]; home?: (number | null)[] } }
