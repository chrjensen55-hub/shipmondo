import { useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native'
import { Check } from 'lucide-react-native'
import { useWizard, CARRIERS, withDeliveryChoice } from '@/lib/wizard-context'
import { carrierOffered, deliveriesFor } from '@/lib/locationRules'
import { useLocations } from '@/lib/location-context'
import { CarrierLogo } from '@/components/CarrierLogo'
import { PriceCheckCard } from '@/components/PriceCheckCard'
import { WizardScreen } from '@/components/WizardScreen'
import { useLang } from '@/lib/i18n'
import { ROOMY_MIN_HEIGHT, TABLET_MIN_WIDTH } from '@/lib/layout'
import { useTapOnce } from '@/lib/useTapOnce'

// Selecting a carrier moves straight on to delivery, so this step has no Continue button. The logos
// are the main target on the screen and are sized to be easy to find and tap on a counter tablet.
// Under them, the card with the calculator character opens the price check (price.tsx): country and
// weight first, then the price of every carrier, and on to the sender step with the choice made.
export default function CarrierStep() {
  const router = useRouter()
  const { draft, setDraft } = useWizard()
  const { activeLocation } = useLocations()
  const tr = useLang()
  const window = useWindowDimensions()
  const tablet = window.width >= TABLET_MIN_WIDTH
  // A tablet lying on its side is not high enough for four large carrier boxes and the price card
  // under them. There the boxes take the lower height they have on a phone, so the card is on
  // screen without scrolling.
  const roomy = tablet && window.height >= ROOMY_MIN_HEIGHT
  // The tapped logo is marked and shows a spinner at once; the next page opens a moment later.
  const tap = useTapOnce()

  // A carrier turned off for this tablet's location never shows up here at all, and neither does
  // one with every delivery choice turned off.
  const carriers = CARRIERS.filter((c) => carrierOffered(activeLocation, c.name))

  function select(name: string) {
    tap.run(name, () => {
      // Switching to a carrier that is not sold here with the current delivery choice (e.g. Business
      // → Bring, or a choice this location has turned off) falls back to Home, or to the first
      // choice the carrier is sold with here.
      setDraft((d) => {
        const sold = deliveriesFor(activeLocation, name)
        const next = { ...d, carrierName: name }
        if (sold.includes(d.deliveryLocation) || !sold.length) return next
        return withDeliveryChoice(next, sold.includes('home') ? 'home' : sold[0])
      })
      router.push('/send/delivery')
    })
  }

  return (
    <WizardScreen title={tr.carrierHeading} subtitle={tr.carrierHint} step={1}>
      <View className="flex-row flex-wrap gap-3">
        {carriers.map((c) => {
          const opening = tap.busy === c.name
          // While one logo is opening, the earlier choice is no longer shown as the chosen one.
          const selected = opening || (tap.busy === null && draft.carrierName === c.name)
          return (
            <Pressable
              key={c.name}
              accessibilityRole="radio"
              accessibilityState={{ selected, busy: opening }}
              accessibilityLabel={c.name}
              onPress={() => select(c.name)}
              className={`min-h-[160px] flex-grow basis-[47%] items-center justify-center rounded-lg border-2 py-8 active:bg-mint ${roomy ? 'sm:min-h-[230px]' : ''} ${selected ? 'border-ocean' : 'border-line'} ${opening ? 'bg-mint' : 'bg-white'}`}
            >
              {opening ? (
                <View className="absolute right-3 top-3 h-6 w-6 items-center justify-center">
                  <ActivityIndicator size="small" color="#0B4F82" />
                </View>
              ) : selected ? (
                <View className="absolute right-3 top-3 h-6 w-6 items-center justify-center rounded-full bg-ocean">
                  <Check size={14} color="#ffffff" />
                </View>
              ) : null}
              <CarrierLogo name={c.name} size={roomy ? 150 : 108} />
            </Pressable>
          )
        })}
      </View>
      <PriceCheckCard roomy={roomy} opening={tap.busy === 'price'} onOpen={() => tap.run('price', () => router.push('/send/price'))} />
    </WizardScreen>
  )
}
