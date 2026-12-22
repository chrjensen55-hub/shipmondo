import type { Address, ShipmentDraft } from './types'

// What is sent to the server for a price and for a booking. Only what that request needs goes
// along, with spaces at the ends removed, so nothing left over from an earlier try (a customs
// line from a parcel that was first going abroad, for example) can make the server refuse it.

const tidy = (value: string | undefined) => (value ?? '').trim()

function tidyAddress(address: Address): Address {
  return {
    ...address,
    fullName: tidy(address.fullName),
    company: tidy(address.company),
    address1: tidy(address.address1),
    address2: tidy(address.address2),
    postalCode: tidy(address.postalCode),
    city: tidy(address.city),
    email: tidy(address.email),
    phone: tidy(address.phone),
  }
}

// A price depends on the route, the parcels and the two addresses. Customs lines play no part.
// `priceList: 'shared'` asks the server for the price list every shop starts with (from version
// 1.14.0). `priceChanges` are the prices this location has changed in it; they go along only when
// there are any. `carrierPercent` is what each carrier costs more than that list, which holds
// PostNord's prices (from version 1.15.0): it always goes along, because a request without it is
// priced as in 1.14, the same for every carrier. The location's price lists of earlier versions
// are not sent any more. The agreement choice goes along only when the location has made one for
// this carrier.
export function quotePayload(draft: ShipmentDraft) {
  return {
    originCountry: draft.originCountry,
    originPostalCode: tidy(draft.originPostalCode),
    destinationCountry: draft.destinationCountry,
    destinationPostalCode: tidy(draft.destinationPostalCode),
    carrierName: draft.carrierName,
    deliveryLocation: draft.deliveryLocation,
    sender: tidyAddress(draft.sender),
    recipient: tidyAddress(draft.recipient),
    parcels: draft.parcels,
    priceList: 'shared' as const,
    ...(draft.priceChanges && Object.keys(draft.priceChanges).length ? { priceChanges: draft.priceChanges } : {}),
    carrierPercent: draft.carrierPercent ?? {},
    ...(typeof draft.ownAgreement === 'boolean' ? { ownAgreement: draft.ownAgreement } : {}),
  }
}

// A booking adds the chosen price. Customs lines go along only when this parcel needs them.
export function bookingPayload(draft: ShipmentDraft, needsCustoms: boolean, idempotencyKey: string) {
  return {
    ...quotePayload(draft),
    contentsType: draft.contentsType,
    selectedQuoteId: draft.selectedQuoteId,
    items: needsCustoms ? draft.items : [],
    ...(needsCustoms && draft.exportReason ? { exportReason: draft.exportReason } : {}),
    confirmation: true as const,
    idempotencyKey,
  }
}
