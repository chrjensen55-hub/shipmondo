export type Address = { fullName: string; company?: string; address1: string; address2?: string; postalCode: string; city: string; country: string; state?: string; email: string; phone: string; instructions?: string }
export type Parcel = { id: string; weight: number; length: number; width: number; height: number }
export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type ShipmentItem = { id: string; description: string; quantity: number; unitValue: number; currency: string; weight: number; originCountry: string; hsCode?: string }
export type ShippingQuote = { id: string; carrier: string; serviceName: string; productCode: string; serviceCodes: string[]; purchasePrice: number; customerPrice: number; currency: string; estimatedDelivery: string; metadata: { source: 'mock' | 'shipmondo'; chargeableWeight: number; requiresCustoms?: boolean; estimated?: boolean; ownAgreement?: boolean } }
// Sent by the native app for the tablet's active shop location: the domestic price list of the
// carrier the customer chose (the location's standard list, or that carrier's own list when it
// has one). See src/lib/carrierRates.ts's rateForWeight.
// `ownAgreement` is the location's choice for that carrier: true books on the shop's own carrier
// agreement, false on Shipmondo's. Missing means no choice was made (see src/lib/agreements.ts).
export type LocationRateBracket = { maxWeight: number; service_point: number | null; home: number }
export type ShipmentDraft = { originCountry: string; originPostalCode: string; destinationCountry: string; destinationPostalCode: string; carrierName?: string; deliveryLocation: DeliveryLocation; sender: Address; recipient: Address; parcels: Parcel[]; contentsType: 'DOCUMENTS' | 'GOODS'; items: ShipmentItem[]; exportReason?: string; selectedQuoteId?: string; locationRates?: LocationRateBracket[]; ownAgreement?: boolean }
