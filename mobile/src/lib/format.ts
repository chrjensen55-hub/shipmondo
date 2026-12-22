import type { Lang } from './i18n'

// Numbers as the customer reads them. Danish writes a decimal comma (82,50), English a point.
// Written out by hand: the app runs on tablets whose system does not always know Danish numbers.

const point = (lang: Lang) => (lang === 'da' ? ',' : '.')

/**
 * A price in DKK without the currency: whole kroner as "145". The price list's prices are whole
 * kroner (the server rounds them); a price that does have øre is written as "82,50".
 */
export function formatPrice(amount: number, lang: Lang): string {
  if (!Number.isFinite(amount)) return ''
  const rounded = Math.round(amount * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace('.', point(lang))
}

/** A weight in kg without the unit: "5", "0,5", "31,5". */
export function formatKg(kg: number, lang: Lang): string {
  return String(kg).replace('.', point(lang))
}

/** A weight class by its limits: "0,5 - 1 kg". */
export function formatWeightRange(lower: number, upper: number, lang: Lang): string {
  return `${formatKg(lower, lang)} - ${formatKg(upper, lang)} kg`
}
