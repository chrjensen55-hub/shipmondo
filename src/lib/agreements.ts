// Shipmondo books every shipment on one of two agreements with the carrier: the shop's own
// agreement (the shop has a customer number with the carrier, set up in its Shipmondo account) or
// Shipmondo's agreement (the shop pays the freight to Shipmondo). POST /shipments chooses with
// `own_agreement`.
//
// From app version 1.12.0 the shop chooses per location and carrier in Admin → Settings →
// Location, and the tablet sends that choice with each price and booking request. Without a
// choice (an older app version, or a location nobody has set up yet) the rule from before applies:
// the own agreement when Shipmondo lists one for the product.

// Shipmondo's answer when a booking asks for an own agreement the account does not have, for
// example "Own agreement Customer number has not been found for shipping agent dao, sender
// country DK, receiver country DK, product code DAO_STH".
const NO_OWN_AGREEMENT = /own agreement.*not been found/i
// Shipmondo's answer when a product is asked for on its agreement but only exists on an own one,
// for example "daoHOME (afhentet) is only available with own agreement."
const OWN_AGREEMENT_ONLY = /only available with own agreement/i

const messageOf = (err: unknown) => (err instanceof Error ? err.message : typeof err === 'string' ? err : '')

export function isNoOwnAgreementError(err: unknown): boolean {
  return NO_OWN_AGREEMENT.test(messageOf(err))
}

export function isOwnAgreementOnlyError(err: unknown): boolean {
  return OWN_AGREEMENT_ONLY.test(messageOf(err))
}

export type AgreementChoice = {
  // The agreement to book on.
  ownAgreement: boolean
  // True when the shop set it in the app. False when it was worked out from Shipmondo's product list.
  chosenInApp: boolean
}

/**
 * Books with `book(ownAgreement)`. When the agreement was not chosen in the app and Shipmondo
 * answers that the account has no own agreement for this carrier, the parcel is booked on
 * Shipmondo's agreement instead: the first try created nothing, so there is still one shipment.
 * A choice made in the app is never changed here; the caller tells the shop to switch it off.
 */
export async function bookOnAgreement<T>(book: (ownAgreement: boolean) => Promise<T>, choice: AgreementChoice): Promise<{ booked: T; ownAgreement: boolean; switched: boolean }> {
  try {
    return { booked: await book(choice.ownAgreement), ownAgreement: choice.ownAgreement, switched: false }
  } catch (err) {
    if (choice.ownAgreement && !choice.chosenInApp && isNoOwnAgreementError(err)) {
      return { booked: await book(false), ownAgreement: false, switched: true }
    }
    throw err
  }
}

// The four carriers of the tablet app, by the names the app uses.
export const APP_CARRIERS = ['DAO', 'Bring', 'PostNord', 'GLS'] as const
export type AppCarrier = (typeof APP_CARRIERS)[number]

// What Shipmondo says about one carrier on this account. `null` means it could not be told.
export type AgreementStatus = { own: boolean | null; shipmondo: boolean | null }

/** Reads the answer to a test price request: a price means yes, a known refusal means no. */
export function agreementAnswer(result: { ok: true } | { ok: false; error: unknown }, asked: 'own' | 'shipmondo'): boolean | null {
  if (result.ok) return true
  if (asked === 'own' && isNoOwnAgreementError(result.error)) return false
  if (asked === 'shipmondo' && isOwnAgreementOnlyError(result.error)) return false
  return null
}
