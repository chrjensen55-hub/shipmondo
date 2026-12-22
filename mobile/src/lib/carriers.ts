import type { DeliveryLocation } from './carrierRates'

// The carriers of the app and what each offers. No React Native code in here, so the server's
// tests can check it against the server's own table (src/lib/priceCheck.ts).

export const CARRIERS = [
  { name: 'DAO', tagline: 'Fast Danish parcel delivery' },
  { name: 'Bring', tagline: 'Flexible Nordic delivery' },
  { name: 'PostNord', tagline: 'Nordic parcel specialist' },
  { name: 'GLS', tagline: 'Affordable European parcels' },
] as const

export const SERVICE_POINT_LABEL: Record<string, string> = { GLS: 'GLS PakkeShop', DAO: 'daoSHOP', PostNord: 'PostNord Service Point', Bring: 'Bring pickup point' }

// Delivery choices each carrier offers, in the order shown on the delivery step. The server books
// the matching Shipmondo product for each (see PRODUCTS_BY_DELIVERY in the web app's
// src/lib/shipmondo/quotes.ts): Bring and DAO have no business (erhverv) product. The server's
// price check uses the same table (CARRIER_DELIVERY_CHOICES in src/lib/priceCheck.ts): change
// both together; src/lib/priceList.test.ts fails when they differ.
export const DELIVERY_OPTIONS: Record<string, DeliveryLocation[]> = {
  PostNord: ['service_point', 'home', 'business'],
  GLS: ['service_point', 'home', 'business'],
  Bring: ['service_point', 'home'],
  DAO: ['service_point', 'home'],
}

export function deliveryOptionsFor(carrierName?: string): DeliveryLocation[] {
  return (carrierName && DELIVERY_OPTIONS[carrierName]) || ['service_point', 'home']
}
