import { createContext, useContext, useState, type ReactNode } from 'react'
import type { Address, DeliveryLocation, ShipmentDraft, ShippingQuote } from './types'
import { boxSizeFor, weightBrackets, type AbroadWeightClass, type DomesticBracket } from './carrierRates'
import { useLocations } from './location-context'
import { defaultLocations } from './locations'
import { abroadRatesFor, ownAgreementFor, ratesFor } from './locationRules'
import { hasPhoneDigits } from './dialCodes'

export const CARRIERS = [
  { name: 'DAO', tagline: 'Fast Danish parcel delivery' },
  { name: 'Bring', tagline: 'Flexible Nordic delivery' },
  { name: 'PostNord', tagline: 'Nordic parcel specialist' },
  { name: 'GLS', tagline: 'Affordable European parcels' },
] as const

export const SERVICE_POINT_LABEL: Record<string, string> = { GLS: 'GLS PakkeShop', DAO: 'daoSHOP', PostNord: 'PostNord Service Point', Bring: 'Bring pickup point' }

// Delivery choices each carrier offers, in the order shown on the delivery step. The server books
// the matching Shipmondo product for each (see PRODUCTS_BY_DELIVERY in the web app's
// src/lib/shipmondo/quotes.ts): Bring and DAO have no business (erhverv) product.
const DELIVERY_OPTIONS: Record<string, DeliveryLocation[]> = {
  PostNord: ['service_point', 'home', 'business'],
  GLS: ['service_point', 'home', 'business'],
  Bring: ['service_point', 'home'],
  DAO: ['service_point', 'home'],
}

export function deliveryOptionsFor(carrierName?: string): DeliveryLocation[] {
  return (carrierName && DELIVERY_OPTIONS[carrierName]) || ['service_point', 'home']
}
export const HS_CODE_RE = /^\d{6}(\d{2}){0,3}$/

const blankAddress = (country = 'DK'): Address => ({ fullName: '', company: '', address1: '', address2: '', postalCode: '', city: '', country, email: '', phone: '' })

export function firstParcelSize(location: DeliveryLocation, domesticBrackets?: DomesticBracket[], abroadBrackets?: AbroadWeightClass[]) {
  const brackets = weightBrackets(location, domesticBrackets, abroadBrackets)
  const first = brackets[0]
  return first !== undefined ? { weight: first, ...boxSizeFor(first) } : { weight: 1, length: 30, width: 20, height: 8 }
}

function initialDraft(): ShipmentDraft {
  const { rates, abroadRates } = defaultLocations()[0]
  return {
    originCountry: 'DK',
    originPostalCode: '',
    destinationCountry: 'DK',
    destinationPostalCode: '',
    carrierName: undefined,
    deliveryLocation: 'home',
    sender: blankAddress(),
    recipient: blankAddress('DK'),
    parcels: [{ id: 'parcel-1', ...firstParcelSize('home', rates, abroadRates) }],
    contentsType: 'GOODS',
    items: [],
    locationRates: rates,
    locationAbroadRates: abroadRates,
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
  // price lists of the chosen carrier for Denmark and for abroad (its own list, or the location's
  // standard list) and the location's agreement choice for that carrier.
  const rates = ratesFor(activeLocation, draftState.carrierName)
  const abroadRates = abroadRatesFor(activeLocation, draftState.carrierName)
  const ownAgreement = ownAgreementFor(activeLocation, draftState.carrierName)
  const draft =
    draftState.locationRates === rates && draftState.locationAbroadRates === abroadRates && draftState.ownAgreement === ownAgreement
      ? draftState
      : { ...draftState, locationRates: rates, locationAbroadRates: abroadRates, ownAgreement }

  function reset() {
    setDraft({ ...initialDraft(), locationRates: activeLocation.rates, locationAbroadRates: activeLocation.abroadRates, ownAgreement: undefined })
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
