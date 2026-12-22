export type Address = { fullName: string; company?: string; address1: string; address2?: string; postalCode: string; city: string; country: string; state?: string; email: string; phone: string; instructions?: string }
export type Parcel = { id: string; weight: number; length: number; width: number; height: number }
export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type ShipmentItem = { id: string; description: string; quantity: number; unitValue: number; currency: string; weight: number; originCountry: string; hsCode?: string }
// `priceList` says where the customer price came from in the price list: the Denmark list or the
// abroad list (with its zone), and the weight class. When the price list has no price for the
// parcel (heavier than its heaviest class), `offPriceList` is true instead and the price comes
// from the carrier's own price plus the markup.
// `shared` marks a price from the one price list every shop uses (src/lib/priceList.ts, app 1.14.0
// and later). It has no zone: the review step shows the delivery choice and the weight class.
// `percent` is the carrier's percent that was added to the list's price, when there was one.
export type QuotePriceList = { area: 'denmark' | 'abroad'; zone?: 'europe1' | 'europe2' | 'norway_switzerland_liechtenstein' | 'rest_of_world' | 'faroe_islands' | 'greenland'; maxWeight: number; shared?: true; percent?: number }
export type ShippingQuote = { id: string; carrier: string; serviceName: string; productCode: string; serviceCodes: string[]; purchasePrice: number; customerPrice: number; currency: string; estimatedDelivery: string; metadata: { source: 'mock' | 'shipmondo'; chargeableWeight: number; requiresCustoms?: boolean; estimated?: boolean; ownAgreement?: boolean; priceList?: QuotePriceList; offPriceList?: boolean } }
// Sent by the native app for the tablet's active shop location: the price lists of the carrier the
// customer chose (the location's standard list, or that carrier's own list when it has one).
// `locationRates` is the Denmark list. `locationAbroadRates` is the abroad list (one price per zone
// and weight class, app 1.13.0 and later); it is sent only for a parcel that leaves the country.
// See src/lib/carrierRates.ts's priceListMatch.
// `ownAgreement` is the location's choice for that carrier: true books on the shop's own carrier
// agreement, false on Shipmondo's. Missing means no choice was made (see src/lib/agreements.ts).
// `priceList: 'shared'` (app 1.14.0 and later) asks for the price list every shop starts with
// instead; such a request sends no location lists, only `priceChanges`: the prices the shop has
// changed on its tablet. See listedPriceFor in src/lib/carrierRates.ts.
// `carrierPercent` (app 1.15.0 and later) is what each carrier costs more than that price list, which
// holds PostNord's prices: carrier name → percent. See carrierPercentFor in src/lib/priceList.ts.
export type LocationRateBracket = { maxWeight: number; service_point: number | null; home: number }
export type LocationAbroadRateBracket = { maxWeight: number; prices: { europe1: number; europe2: number; norway_switzerland_liechtenstein: number; rest_of_world: number; faroe_islands: number; greenland: number } }
export type ShipmentDraft = { originCountry: string; originPostalCode: string; destinationCountry: string; destinationPostalCode: string; carrierName?: string; deliveryLocation: DeliveryLocation; sender: Address; recipient: Address; parcels: Parcel[]; contentsType: 'DOCUMENTS' | 'GOODS'; items: ShipmentItem[]; exportReason?: string; selectedQuoteId?: string; locationRates?: LocationRateBracket[]; locationAbroadRates?: LocationAbroadRateBracket[]; priceList?: 'shared'; priceChanges?: Record<string, number>; carrierPercent?: Record<string, number>; ownAgreement?: boolean }
