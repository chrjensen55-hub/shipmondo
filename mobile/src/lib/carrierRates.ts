// The weight classes the customer chooses between, and a reasonable box for each of them.
//
// The prices themselves are not in the app. From version 1.14.0 every shop and every carrier uses
// one price list, which lives on the server (src/lib/priceList.ts in the web app): the price check
// asks /api/price-check and the review step shows what /api/quotes answers, so a new price list
// reaches the tablets without a new app version. No React Native code in here, so the server's
// tests can check this file against the price list (src/lib/priceList.test.ts).

export type DeliveryLocation = 'home' | 'service_point' | 'business'
export type BoxSize = { length: number; width: number; height: number }

// Upper limits in kg, as on the price list. The price list has two more columns, 0.25 kg and 3 kg.
// They cost the same as 0.5 kg and 5 kg in every row, so the customer is not asked to tell them apart.
const COMMON_WEIGHT_CLASSES = [0.5, 1, 2, 5, 10, 15, 20, 25, 30]

// The heaviest class is 35 kg to these countries (Denmark, the Nordic countries and the North
// Atlantic) and 31.5 kg to every other country.
export const HEAVIEST_35_KG_COUNTRIES: readonly string[] = ['DK', 'FI', 'FO', 'GL', 'IS', 'NO', 'SE']

// No country has a pickup point price above this weight.
export const HEAVIEST_PICKUP_POINT_KG = 20

/**
 * The weight classes to choose between. Without a country (the parcel step comes before the
 * recipient's country) the classes go up to 35 kg; with a delivery choice of pickup point they
 * stop at the heaviest pickup point class.
 */
export function weightClasses(country?: string, location?: DeliveryLocation): number[] {
  const heaviest = country === undefined || HEAVIEST_35_KG_COUNTRIES.includes(country) ? 35 : 31.5
  const all = [...COMMON_WEIGHT_CLASSES, heaviest]
  return location === 'service_point' ? all.filter((kg) => kg <= HEAVIEST_PICKUP_POINT_KG) : all
}

// The suggested box of a weight class must not weigh more by volume (length × width × height / 5000)
// than the class itself, or the server charges the parcel in the next class up. That happened to
// the 2 kg class until version 1.13.0: its box was the 3 kg one (2.6 kg by volume), so a 2 kg
// parcel cost the 5 kg price. Same table as the web app's src/lib/carrierRates.ts.
const BOX_SIZES: (BoxSize & { upTo: number })[] = [
  { upTo: 0.5, length: 25, width: 18, height: 5 },
  { upTo: 1, length: 30, width: 20, height: 8 },
  { upTo: 2, length: 32, width: 25, height: 12 },
  { upTo: 3, length: 35, width: 25, height: 15 },
  { upTo: 5, length: 40, width: 30, height: 20 },
  { upTo: 10, length: 45, width: 35, height: 25 },
  { upTo: 20, length: 50, width: 40, height: 30 },
  { upTo: 35, length: 60, width: 45, height: 35 },
]

export function boxSizeFor(maxWeight: number): BoxSize {
  const match = BOX_SIZES.find((b) => maxWeight <= b.upTo) ?? BOX_SIZES[BOX_SIZES.length - 1]
  return { length: match.length, width: match.width, height: match.height }
}
