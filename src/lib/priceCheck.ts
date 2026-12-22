import type { DeliveryLocation } from './carrierRates'
import { carrierPercentFor, heaviestSharedWeight, sharedPriceFor, withCarrierPercent, type CarrierPercent, type PriceChanges } from './priceList'

// The price check of the tablet app (from version 1.14.0): the customer chooses a country and a
// weight and sees what each carrier costs, before any address is typed. The prices are the shared
// price list's (src/lib/priceList.ts), so they are the prices the review step shows afterwards.

// The carriers of the tablet app and the delivery choices each offers, in the order the app shows
// them. The same table as DELIVERY_OPTIONS in mobile/src/lib/carriers.ts: change both together.
// A shop can turn single choices off on its tablet (app 1.15.0 and later); the tablet then leaves
// them out of what it shows, so nothing about that is known here.
export const CARRIER_DELIVERY_CHOICES: Record<string, DeliveryLocation[]> = {
  DAO: ['service_point', 'home'],
  Bring: ['service_point', 'home'],
  PostNord: ['service_point', 'home', 'business'],
  GLS: ['service_point', 'home', 'business'],
}

export type PriceCheckOption = { carrier: string; deliveryLocation: DeliveryLocation; price: number; maxWeight: number }

// `options` is empty when nothing can be offered. `reason` then says why: the price list has no
// price for this weight ('no_price', with `heaviest` = the heaviest parcel it does have a price
// for to this country, when there is one), or no carrier has a product for this country ('no_carrier').
export type PriceCheckResult = { options: PriceCheckOption[]; reason?: 'no_price' | 'no_carrier'; heaviest?: number }

/**
 * `canDeliver` says whether a carrier has a product for a delivery choice on this route. With a
 * Shipmondo account it comes from Shipmondo's product list; the sample mode says yes to everything.
 * `changes` are the prices the shop has changed on its tablet. `percents` is what each carrier
 * costs more than the list's price, which is PostNord's (app 1.15.0 and later); without it every
 * carrier costs the same.
 */
export function priceCheckResult(originCountry: string, destinationCountry: string, weightKg: number, canDeliver: (carrier: string, location: DeliveryLocation) => boolean, changes?: PriceChanges, percents?: CarrierPercent): PriceCheckResult {
  const options: PriceCheckOption[] = []
  let priced = false
  for (const [carrier, locations] of Object.entries(CARRIER_DELIVERY_CHOICES)) {
    for (const deliveryLocation of locations) {
      const listed = sharedPriceFor(originCountry, destinationCountry, deliveryLocation, weightKg, changes)
      if (!listed) continue
      priced = true
      if (canDeliver(carrier, deliveryLocation)) options.push({ carrier, deliveryLocation, price: withCarrierPercent(listed.price, carrierPercentFor(percents, carrier)), maxWeight: listed.maxWeight })
    }
  }
  if (options.length) return { options }
  if (priced) return { options, reason: 'no_carrier' }
  const heaviest = heaviestSharedWeight(originCountry, destinationCountry)
  return { options, reason: 'no_price', ...(heaviest !== undefined ? { heaviest } : {}) }
}
