import type { AbroadBracket, AbroadZone } from './abroadRates'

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
// Sent to the server so /api/quotes and /api/shipments price using this tablet's active shop
// location: the price lists of the chosen carrier for Denmark and for abroad, and whether that
// carrier is booked on the shop's own agreement or on Shipmondo's (undefined = not chosen yet) —
// see src/lib/locationRules.ts and src/lib/abroadRates.ts.
export type LocationRateBracket = { maxWeight: number; service_point: number | null; home: number }
export type LocationAbroadRateBracket = AbroadBracket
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
  locationRates?: LocationRateBracket[]
  locationAbroadRates?: LocationAbroadRateBracket[]
  ownAgreement?: boolean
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
  // `priceList` says where the price came from in the location's price list: the Denmark list or
  // the abroad list (with its zone), and the weight class. `offPriceList` is true when the price
  // list has no price for the parcel and the carrier's own price was used instead.
  metadata: { source: 'mock' | 'shipmondo'; chargeableWeight: number; requiresCustoms?: boolean; estimated?: boolean; ownAgreement?: boolean; priceList?: { area: 'denmark' | 'abroad'; zone?: AbroadZone; maxWeight: number }; offPriceList?: boolean }
}
