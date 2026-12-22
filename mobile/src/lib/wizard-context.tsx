import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Address, DeliveryLocation, ShipmentDraft, ShippingQuote } from './types'
import { boxSizeFor, weightClasses } from './carrierRates'
import { useLocations } from './location-context'
import { carrierPercents, ownAgreementFor } from './locationRules'
import { hasPhoneDigits } from './dialCodes'

// The carriers and their delivery choices live in carriers.ts; they are passed on from here so
// the steps keep one place to import from.
export { CARRIERS, SERVICE_POINT_LABEL, deliveryOptionsFor } from './carriers'
export const HS_CODE_RE = /^\d{6}(\d{2}){0,3}$/

const blankAddress = (country = 'DK'): Address => ({ fullName: '', company: '', address1: '', address2: '', postalCode: '', city: '', country, email: '', phone: '' })

// The lightest weight class of a delivery choice, in its suggested box: what a parcel starts as
// until the customer chooses a weight.
export function firstParcelSize(location: DeliveryLocation) {
  const lightest = weightClasses(undefined, location)[0]
  return { weight: lightest, ...boxSizeFor(lightest) }
}

/**
 * The draft with another delivery choice. A parcel whose weight class the new choice does not have
 * (a pickup point stops at a lower weight) goes back to the lightest class; the weight is chosen
 * on the parcel step anyway.
 */
export function withDeliveryChoice(draft: ShipmentDraft, location: DeliveryLocation): ShipmentDraft {
  const classes = weightClasses(undefined, location)
  return { ...draft, deliveryLocation: location, parcels: draft.parcels.map((p) => (classes.includes(p.weight) ? p : { ...p, ...firstParcelSize(location) })) }
}

function initialDraft(): ShipmentDraft {
  return {
    originCountry: 'DK',
    originPostalCode: '',
    destinationCountry: 'DK',
    destinationPostalCode: '',
    carrierName: undefined,
    deliveryLocation: 'home',
    sender: blankAddress(),
    recipient: blankAddress('DK'),
    parcels: [{ id: 'parcel-1', ...firstParcelSize('home') }],
    contentsType: 'GOODS',
    items: [],
  }
}

type WizardContextValue = {
  draft: ShipmentDraft
  setDraft: React.Dispatch<React.SetStateAction<ShipmentDraft>>
  quotes: ShippingQuote[]
  setQuotes: React.Dispatch<React.SetStateAction<ShippingQuote[]>>
  needsCustoms: boolean
  setNeedsCustoms: React.Dispatch<React.SetStateAction<boolean>>
  reset: () => void
}

const WizardContext = createContext<WizardContextValue | null>(null)

export function WizardProvider({ children }: { children: ReactNode }) {
  const { activeLocation } = useLocations()
  const [draftState, setDraft] = useState<ShipmentDraft>(initialDraft)
  const [quotes, setQuotes] = useState<ShippingQuote[]>([])
  const [needsCustoms, setNeedsCustoms] = useState(false)

  // Derived during render (not stored via an effect) so the draft always carries whichever
  // location is currently active on this tablet, including a location switched mid-flow: the
  // location's agreement choice for the chosen carrier, and the prices the location has changed in
  // the price list, and what each carrier costs more than PostNord there. The standard prices are
  // no part of the draft: they are on the server.
  const ownAgreement = ownAgreementFor(activeLocation, draftState.carrierName)
  const priceChanges = activeLocation.priceChanges
  // Kept between redraws for as long as the location is the same, so the draft is too.
  const carrierPercent = useMemo(() => carrierPercents(activeLocation), [activeLocation])
  const draft =
    draftState.ownAgreement === ownAgreement && draftState.priceChanges === priceChanges && draftState.carrierPercent === carrierPercent ? draftState : { ...draftState, ownAgreement, priceChanges, carrierPercent }

  function reset() {
    setDraft({ ...initialDraft(), ownAgreement: undefined })
    setQuotes([])
    setNeedsCustoms(false)
  }
  return <WizardContext.Provider value={{ draft, setDraft, quotes, setQuotes, needsCustoms, setNeedsCustoms, reset }}>{children}</WizardContext.Provider>
}

export function useWizard() {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('useWizard must be used within WizardProvider')
  return ctx
}

// Refresh only asks for confirmation when the customer's details were actually started, so an
// empty wizard restarts immediately.
export function hasActiveShipmentData(draft: ShipmentDraft): boolean {
  return Boolean(
    draft.carrierName ||
      draft.sender.fullName.trim() ||
      draft.sender.address1.trim() ||
      draft.recipient.fullName.trim() ||
      draft.recipient.address1.trim() ||
      // The country code alone (set when a country is chosen) is not something the customer typed.
      hasPhoneDigits(draft.recipient.phone) ||
      draft.recipient.email.trim() ||
      draft.items.length > 0,
  )
}
