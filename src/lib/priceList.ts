import type { DeliveryLocation } from './carrierRates'

// Pak & Send's price list from 1 January 2027: the sheet "Pak & Send Prisliste" of the workbook
// "Pak og Send prislister PostNord 2027" (factor 2). It is the one price list every shop starts
// with (owner's rule of 22 Dec 2026). Its prices are PostNord's: from tablet app 1.15.0 the other
// carriers cost them plus a percent the shop sets per carrier (see carrierPercentFor below). The tablet app from version 1.14.0 asks for it with
// `priceList: 'shared'` in each request and holds no prices of its own, so a new sheet only has to
// be put in here: the tablets then show and charge the new prices without a new app version.
//
// Prices are in DKK. For Denmark and the EU they include 25 % VAT; outside the EU they include the
// fixed customs fee of 125 kr per parcel. The prices are for parcels sent from Denmark.
//
// The figures below are the sheet's own, with øre. The customer never pays øre (owner's rule of
// 22 Dec 2026): the price is rounded to a whole krone where it is read (sharedPriceFor), and a
// price that ends in 50 øre goes up: 202,50 becomes 203 and 82,50 becomes 83. Keep the sheet's
// figures here, so this file can always be compared with the sheet.
//
// How the sheet's rows are used (owner's rules of 22 Dec 2026):
// - "Service Point" is the pickup point choice, "Home" the home choice. The "Parcel Locker" rows
//   have the same prices as the Service Point rows and never go to a higher weight, so they are
//   not used. The return rows are not used: the app does not sell returns.
// - Business costs the same as home, for now (BUSINESS_COSTS_AS_HOME). The sheet's "Business"
//   rows are kept below, unused, for the day that changes.
// - Outside Denmark no carrier is sold with a pickup point, for now (PICKUP_POINT_ONLY_IN_DENMARK).
//   The sheet's "Service Point" rows of other countries are kept below, unused, for the same reason.
// - The Faroe Islands and Greenland have "Fly" rows (by air) and "Economy" rows (by ship), Iceland
//   only "Fly" rows. The app books PostNord's Home and Parcel products, which go by air; the
//   Economy products (by ship) are other products, which the app does not sell. So the Fly rows
//   are used. Selling the cheaper ship parcels would be a new delivery choice in the app.
// - "–" on the sheet is null here: no price for that weight.
// - The sheet prices Northern Ireland like Ireland. The app only knows the country (United
//   Kingdom), so Northern Ireland is priced like the rest of the United Kingdom.
//
// This list is the standard for every shop. A shop can change any price of it on its tablet
// (Admin → Settings → Location). Its changes are kept on the tablet and sent along with each
// request as `priceChanges`; a price the shop has not changed follows this file.
//
// Change the prices only from a new sheet. priceList.test.ts checks this file against figures
// read from the sheet, and against the weight classes the tablet app shows (mobile/src/lib/priceClasses.ts).

// The upper limit in kg of each weight class, as the columns of the sheet. Denmark, the Nordic
// countries and the North Atlantic go up to 35 kg, the rest of Europe and the world to 31.5 kg.
export const NORDIC_WEIGHTS = [0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 35] as const
export const WORLD_WEIGHTS = [0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 30, 31.5] as const

type PriceRow = readonly (number | null)[]

export type PriceGroup = {
  id: string
  // The heading of the section on the sheet.
  heading: string
  // ISO codes of the countries in the section. Empty for "Øvrig verden": every country that is not named.
  countries: readonly string[]
  // Countries of the section where the pickup point choice is not offered (footnote 2 of the sheet).
  noServicePoint?: readonly string[]
  // 'eu': the prices include VAT. 'outside_eu': they include the customs fee instead.
  tax: 'eu' | 'outside_eu'
  weights: readonly number[]
  // One price per weight class, in the order of `weights`. A choice that is missing is not offered.
  prices: Partial<Record<DeliveryLocation, PriceRow>>
}

export const PRICE_GROUPS: readonly PriceGroup[] = [
  {
    id: 'denmark',
    heading: 'Danmark',
    countries: ['DK'],
    tax: 'eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      service_point: [82.5, 82.5, 82.5, 102.5, 145, 145, 195, 220, 230, null, null, null],
      home: [112.5, 112.5, 112.5, 132.5, 172.5, 172.5, 220, 260, 285, 310, 322.5, 347.5],
      business: [107.5, 107.5, 107.5, 120, 135, 135, 175, 235, 247.5, 285, 322.5, 347.5],
    },
  },
  {
    id: 'finland',
    heading: 'Finland',
    countries: ['FI'],
    tax: 'eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      service_point: [197.5, 197.5, 210, 262.5, 285, 285, 475, 607.5, 732.5, null, null, null],
      home: [275, 275, 285, 330, 357.5, 357.5, 535, 665, 790, 872.5, 960, 1060],
      business: [237.5, 237.5, 257.5, 310, 340, 340, 567.5, 727.5, 885, 990, 1097.5, 1217.5],
    },
  },
  {
    id: 'faroe_islands',
    heading: 'Færøerne',
    countries: ['FO'],
    tax: 'outside_eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      home: [449, 449, 485, 593, 811, 811, 1025, 1241, 1459, 1677, 1891, 2107],
      business: [451, 451, 489, 599, 817, 817, 1037, 1251, 1471, 1691, 1909, 2127],
    },
  },
  {
    id: 'greenland',
    heading: 'Grønland',
    countries: ['GL'],
    tax: 'outside_eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      home: [495, 495, 695, 741, 1021, 1021, 1483, 2223, 2959, 3695, 4433, 4911],
      business: [497, 497, 701, 745, 1027, 1027, 1493, 2233, 2971, 3709, 4451, 4931],
    },
  },
  {
    id: 'iceland',
    heading: 'Island',
    countries: ['IS'],
    tax: 'outside_eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      home: [545, 545, 553, 647, 673, 673, 899, 1173, 1445, 1573, 1717, 1877],
      business: [611, 611, 623, 729, 763, 763, 1037, 1363, 1689, 1843, 2015, 2209],
    },
  },
  {
    id: 'norway',
    heading: 'Norge',
    countries: ['NO'],
    tax: 'outside_eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      service_point: [343, 343, 353, 411, 441, 441, 535, 619, 695, null, null, null],
      home: [403, 403, 411, 465, 495, 495, 587, 667, 743, 791, 847, 903],
      business: [387, 387, 397, 469, 505, 505, 623, 719, 813, 877, 943, 1017],
    },
  },
  {
    id: 'sweden',
    heading: 'Sverige',
    countries: ['SE'],
    tax: 'eu',
    weights: NORDIC_WEIGHTS,
    prices: {
      service_point: [137.5, 137.5, 160, 160, 160, 160, 232.5, 307.5, 367.5, null, null, null],
      home: [215, 215, 237.5, 237.5, 237.5, 237.5, 307.5, 380, 437.5, 532.5, 610, 665],
      business: [165, 165, 192.5, 192.5, 192.5, 192.5, 282.5, 370, 442.5, 562.5, 657.5, 727.5],
    },
  },
  {
    id: 'benelux_poland_germany_france',
    heading: 'Belgien, Luxembourg, Nederlandene, Polen og Tyskland, Frankrig, Monaco',
    countries: ['BE', 'LU', 'NL', 'PL', 'DE', 'FR', 'MC'],
    noServicePoint: ['MC'],
    tax: 'eu',
    weights: WORLD_WEIGHTS,
    prices: {
      service_point: [145, 145, 170, 170, 170, 170, 252.5, 337.5, 402.5, null, null, null],
      home: [177.5, 177.5, 202.5, 202.5, 202.5, 202.5, 285, 370, 432.5, 550, 642.5, 702.5],
      business: [175, 175, 207.5, 207.5, 207.5, 207.5, 305, 400, 485, 615, 720, 797.5],
    },
  },
  {
    id: 'switzerland_united_kingdom',
    heading: 'Liechtenstein, Schweiz og Storbritannien (ekskl. Nordirland)',
    countries: ['LI', 'CH', 'GB'],
    tax: 'outside_eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [377, 377, 391, 453, 483, 483, 591, 675, 757, 813, 871, 937],
      business: [409, 409, 419, 501, 535, 535, 669, 771, 877, 945, 1019, 1099],
    },
  },
  {
    id: 'baltics_central_europe',
    heading: 'Estland, Letland, Litauen, Slovakiet, Slovenien, Tjekkiet, Ungarn og Østrig',
    countries: ['EE', 'LV', 'LT', 'SK', 'SI', 'CZ', 'HU', 'AT'],
    tax: 'eu',
    weights: WORLD_WEIGHTS,
    prices: {
      service_point: [322.5, 322.5, 352.5, 507.5, 562.5, 562.5, 682.5, 885, 1055, null, null, null],
      home: [350, 350, 375, 530, 585, 585, 705, 907.5, 1077.5, 1207.5, 1347.5, 1477.5],
      business: [390, 390, 420, 610, 675, 675, 825, 1065, 1270, 1422.5, 1595, 1755],
    },
  },
  {
    id: 'southern_europe_ireland',
    heading: 'Bulgarien, Irland, Nordirland, Italien, Kroatien, Portugal, Rumænien og Spanien',
    countries: ['BG', 'IE', 'IT', 'HR', 'PT', 'RO', 'ES'],
    noServicePoint: ['BG', 'HR', 'RO'],
    tax: 'eu',
    weights: WORLD_WEIGHTS,
    prices: {
      service_point: [337.5, 337.5, 362.5, 502.5, 537.5, 537.5, 767.5, 902.5, 1040, null, null, null],
      home: [362.5, 362.5, 385, 525, 562.5, 562.5, 790, 925, 1062.5, 1197.5, 1335, 1462.5],
      business: [402.5, 402.5, 432.5, 605, 655, 655, 920, 1085, 1247.5, 1410, 1575, 1737.5],
    },
  },
  {
    id: 'greece',
    heading: 'Grækenland',
    countries: ['GR'],
    tax: 'eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [490, 490, 510, 620, 632.5, 632.5, 895, 1202.5, 1507.5, 1835, 2010, 2212.5],
      business: [557.5, 557.5, 585, 715, 732.5, 732.5, 1050, 1417.5, 1782.5, 2175, 2390, 2630],
    },
  },
  {
    id: 'cyprus_malta',
    heading: 'Cypern og Malta',
    countries: ['CY', 'MT'],
    tax: 'eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [525, 525, 535, 652.5, 685, 685, 967.5, 1310, 1650, null, null, null],
      business: [607.5, 607.5, 622.5, 755, 797.5, 797.5, 1140, 1547.5, 1955, 2147.5, 2362.5, 2605],
    },
  },
  {
    id: 'other_europe',
    heading: 'Øvrige Europa (ekskl. Cypern og Malta)',
    countries: ['AL', 'AD', 'AM', 'AZ', 'BA', 'GE', 'GI', 'BY', 'KZ', 'KG', 'MK', 'MD', 'ME', 'RU', 'SM', 'RS', 'TJ', 'TM', 'TR', 'UA', 'UZ', 'VA'],
    tax: 'outside_eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [545, 545, 553, 647, 673, 673, 899, 1173, 1445, null, null, null],
      business: [611, 611, 623, 729, 763, 763, 1037, 1363, 1689, 1843, 2015, 2209],
    },
  },
  {
    id: 'canada_usa',
    heading: 'Canada og USA',
    countries: ['CA', 'US'],
    tax: 'outside_eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [499, 499, 531, 583, 709, 709, 967, 1341, 1731, null, null, null],
      business: [555, 555, 599, 663, 821, 821, 1143, 1609, 2099, null, null, null],
    },
  },
  {
    id: 'east_asia',
    heading: 'Hong Kong, Japan, Kina, Macao, Taiwan og Sydkorea',
    countries: ['HK', 'JP', 'CN', 'MO', 'TW', 'KR'],
    tax: 'outside_eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [null, 427, 447, 483, 601, 601, 777, 1043, 1317, null, null, null],
      business: [465, 465, 495, 537, 683, 683, 905, 1235, 1579, null, null, null],
    },
  },
  {
    id: 'rest_of_world',
    heading: 'Øvrig verden',
    countries: [],
    tax: 'outside_eu',
    weights: WORLD_WEIGHTS,
    prices: {
      home: [615, 615, 635, 931, 947, 947, 1595, 2335, 3079, null, null, null],
      business: [691, 691, 715, 1069, 1091, 1091, 1867, 2761, 3659, null, null, null],
    },
  },
]

const REST_OF_WORLD = PRICE_GROUPS.find((group) => group.countries.length === 0) as PriceGroup
const GROUP_BY_COUNTRY: Record<string, PriceGroup> = {}
for (const group of PRICE_GROUPS) for (const code of group.countries) GROUP_BY_COUNTRY[code] = group

/** The section of the price list a destination country belongs to. */
export function priceGroupFor(countryCode: string): PriceGroup {
  return GROUP_BY_COUNTRY[countryCode] ?? REST_OF_WORLD
}

// The owner's rules of 22 Dec 2026 on top of the sheet, both "for now".
export const BUSINESS_COSTS_AS_HOME = true
export const PICKUP_POINT_ONLY_IN_DENMARK = true

// The two price columns a shop sees and can change: a pickup point, and an address (home and
// business, which cost the same).
export type PriceColumn = 'service_point' | 'home' | 'business'

/** The row of the sheet a delivery choice is priced from. */
function columnFor(location: DeliveryLocation): PriceColumn {
  return location === 'business' && BUSINESS_COSTS_AS_HOME ? 'home' : location
}

/** Whether a delivery choice is sold to this country at all. */
function isSold(group: PriceGroup, destinationCountry: string, location: DeliveryLocation): boolean {
  if (location !== 'service_point') return true
  if (PICKUP_POINT_ONLY_IN_DENMARK && destinationCountry !== 'DK') return false
  return !group.noServicePoint?.includes(destinationCountry)
}

/**
 * True for a request with the shared price list that asks for a pickup point outside Denmark.
 * Such a request gets no price at all, never the carrier's own price with a markup.
 */
export function pickupPointNotSold(request: { originCountry: string; destinationCountry: string; deliveryLocation: DeliveryLocation; priceList?: 'shared' }): boolean {
  return PICKUP_POINT_ONLY_IN_DENMARK && request.priceList === 'shared' && request.deliveryLocation === 'service_point' && request.destinationCountry !== 'DK'
}

// The weight classes shown to the customer and to the shop: the sheet's columns without 0.25 kg
// and 3 kg, which cost the same as 0.5 kg and 5 kg in every row (priceList.test.ts checks that).
// The tablet app has the same classes in mobile/src/lib/carrierRates.ts.
const HIDDEN_COLUMNS = [0.25, 3]
export function shownWeights(group: PriceGroup): number[] {
  return group.weights.filter((kg) => !HIDDEN_COLUMNS.includes(kg))
}
/** The shown weight class a column of the sheet belongs to. */
const shownClassOf = (group: PriceGroup, columnKg: number) => shownWeights(group).find((kg) => kg >= columnKg) ?? columnKg

/** What the customer pays for a price of the sheet: whole kroner, and 50 øre goes up. */
export const wholeKroner = (sheetPrice: number) => Math.round(sheetPrice)

// A shop's own prices: the prices it has changed, by cell. A cell is a section of the list, a
// price column and a shown weight class, for example "denmark|home|2" or "sweden|home|0.5".
export type PriceChanges = Record<string, number>
export const priceCell = (groupId: string, column: PriceColumn, shownKg: number) => `${groupId}|${column}|${shownKg}`

export type SharedPrice = { price: number; maxWeight: number; group: string; changed?: true }

/**
 * The price the customer pays for a parcel from Denmark to this country with this delivery choice,
 * in whole kroner, or undefined when the list has none (the choice is not sold there, or the
 * parcel is heavier than the list goes). The parcel is charged in the lightest weight class it
 * fits in that has a price. `changes` are the prices the shop has changed on its tablet: a changed
 * price is used instead of the standard one. `maxWeight` is the shown weight class of the price.
 */
export function sharedPriceFor(originCountry: string, destinationCountry: string, location: DeliveryLocation, weightKg: number, changes?: PriceChanges): SharedPrice | undefined {
  if (originCountry !== 'DK' || !(weightKg > 0)) return undefined
  const group = priceGroupFor(destinationCountry)
  if (!isSold(group, destinationCountry, location)) return undefined
  const column = columnFor(location)
  const row = group.prices[column]
  if (!row) return undefined
  for (let i = 0; i < group.weights.length; i++) {
    const price = row[i]
    if (weightKg <= group.weights[i] && typeof price === 'number') {
      const maxWeight = shownClassOf(group, group.weights[i])
      const own = changes?.[priceCell(group.id, column, maxWeight)]
      // Only a whole, positive number counts as a shop's own price.
      if (typeof own === 'number' && Number.isInteger(own) && own > 0) return { price: own, maxWeight, group: group.id, changed: true }
      return { price: wholeKroner(price), maxWeight, group: group.id }
    }
  }
  return undefined
}

// The price list is PostNord's price: the base price. From tablet app 1.15.0 (owner's rule of
// 22 Dec 2026) every other carrier costs that price plus a percent, which each shop sets per
// carrier on its tablet (Admin → Settings → Location; 10 % to start with for DAO, Bring and GLS,
// and 0 means the same price as PostNord). The tablet sends its percents with every price check,
// price and booking request, by the carrier names of the app. A request without them comes from
// an app version before 1.15.0 and is priced as it was then: the same price for every carrier.
export type CarrierPercent = Record<string, number>

/** The percent this carrier costs more than the price list, from what the tablet sent. 0 when it sent none for the carrier. */
export function carrierPercentFor(percents: CarrierPercent | undefined, carrier: string | undefined): number {
  if (!percents || !carrier) return 0
  const wanted = carrier.toLowerCase()
  for (const [name, percent] of Object.entries(percents)) {
    const key = name.toLowerCase()
    // Shipmondo writes some carrier names differently from the app ("dao" for DAO), so the names
    // are compared the way the quotes compare them: without capitals, and one may contain the other.
    if ((key.includes(wanted) || wanted.includes(key)) && typeof percent === 'number' && Number.isFinite(percent) && percent > 0) return percent
  }
  return 0
}

/** A price-list price with a carrier's percent on top: whole kroner, and 50 øre goes up (83 + 10 % = 91,30, so 91). */
export function withCarrierPercent(price: number, percent: number): number {
  return percent > 0 ? Math.round((price * (100 + percent)) / 100) : price
}

/** The heaviest parcel the list has a price for to this country, with any delivery choice that is sold there. */
export function heaviestSharedWeight(originCountry: string, destinationCountry: string): number | undefined {
  if (originCountry !== 'DK') return undefined
  const group = priceGroupFor(destinationCountry)
  let heaviest: number | undefined
  for (const location of ['service_point', 'home', 'business'] as const) {
    const row = group.prices[columnFor(location)]
    if (!row || !isSold(group, destinationCountry, location)) continue
    row.forEach((price, i) => {
      if (typeof price === 'number' && (heaviest === undefined || group.weights[i] > heaviest)) heaviest = group.weights[i]
    })
  }
  return heaviest
}

// The standard price list as the tablet's location screen shows it: one section per country group,
// with the weight classes and the standard price of each cell a shop can change. null = no price
// (not sold at that weight). Only the columns in use are sent: a pickup point in Denmark only, and
// "home" for home and business.
export type PriceListSection = {
  id: string
  heading: string
  countries: readonly string[]
  weights: number[]
  prices: Partial<Record<PriceColumn, (number | null)[]>>
}

export function priceListSections(): PriceListSection[] {
  return PRICE_GROUPS.map((group) => {
    const weights = shownWeights(group)
    // A country of the section where every choice of the section is sold.
    const sample = group.countries.find((code) => !group.noServicePoint?.includes(code)) ?? ''
    const prices: PriceListSection['prices'] = {}
    for (const column of ['service_point', 'home', 'business'] as const) {
      if (column === 'business' && BUSINESS_COSTS_AS_HOME) continue
      const row = group.prices[column]
      if (!row || (column === 'service_point' && !isSold(group, sample || 'XX', 'service_point'))) continue
      // The standard price of a shown class is the price of its own column on the sheet.
      prices[column] = weights.map((kg) => {
        const price = row[group.weights.indexOf(kg)]
        return typeof price === 'number' ? wholeKroner(price) : null
      })
    }
    return { id: group.id, heading: group.heading, countries: group.countries, weights, prices }
  })
}
