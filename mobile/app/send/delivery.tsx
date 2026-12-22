import { useRouter } from 'expo-router'
import { Image, Pressable, Text, View } from 'react-native'
import { WizardScreen } from '@/components/WizardScreen'
import { useWizard, SERVICE_POINT_LABEL, withDeliveryChoice } from '@/lib/wizard-context'
import { useLocations } from '@/lib/location-context'
import { deliveriesFor } from '@/lib/locationRules'
import { useLang } from '@/lib/i18n'
import type { DeliveryLocation } from '@/lib/types'

// require() (not import) is the standard Expo/React Native pattern for static image assets - see
// CarrierLogo.tsx for why.
/* eslint-disable @typescript-eslint/no-require-imports */
const servicePointImage = require('../../assets/images/service-point.png')
const homeDeliveryImage = require('../../assets/images/home-delivery.png')
const businessDeliveryImage = require('../../assets/images/business-delivery.png')
/* eslint-enable @typescript-eslint/no-require-imports */

export default function DeliveryStep() {
  const router = useRouter()
  const { draft, setDraft } = useWizard()
  const { activeLocation } = useLocations()
  const tr = useLang()

  // The choices this location sells the carrier with (Admin → Settings → Location).
  const choices = deliveriesFor(activeLocation, draft.carrierName)

  function select(location: DeliveryLocation) {
    setDraft((d) => withDeliveryChoice(d, location))
  }

  const servicePointLabel = draft.carrierName ? (SERVICE_POINT_LABEL[draft.carrierName] ?? tr.servicePointFallback) : tr.servicePointFallback
  const cards: Record<DeliveryLocation, { image: number; title: string; subtitle: string }> = {
    service_point: { image: servicePointImage, title: servicePointLabel, subtitle: tr.servicePointSubtitle },
    home: { image: homeDeliveryImage, title: tr.homeDelivery, subtitle: tr.homeDeliverySubtitle },
    business: { image: businessDeliveryImage, title: tr.businessDelivery, subtitle: tr.businessDeliverySubtitle },
  }

  return (
    <WizardScreen
      title={tr.deliveryHeading}
      subtitle={tr.deliveryHint}
      step={2}
      onContinue={() => router.push('/send/parcel')}
      // The chosen delivery is one of those shown (it is not when the location's choices were changed meanwhile).
      continueDisabled={!choices.includes(draft.deliveryLocation)}
      continueHint={tr.deliveryHint}
    >
      {choices.map((location) => (
        <DeliveryCard key={location} selected={draft.deliveryLocation === location} onPress={() => select(location)} {...cards[location]} />
      ))}
    </WizardScreen>
  )
}

function DeliveryCard({ selected, onPress, image, title, subtitle }: { selected: boolean; onPress: () => void; image: number; title: string; subtitle: string }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      className={`flex-row items-center gap-4 rounded-md border-2 bg-white p-4 active:bg-cream sm:gap-5 sm:p-5 ${selected ? 'border-ocean' : 'border-line'}`}
    >
      <Image source={image} className="h-[72px] w-[72px] sm:h-[104px] sm:w-[104px]" resizeMode="contain" alt="" />
      <View className="flex-1 gap-1">
        <Text className="text-base font-bold text-ink sm:text-xl">{title}</Text>
        <Text className="text-sm text-muted sm:text-base">{subtitle}</Text>
      </View>
      <View className={`h-7 w-7 items-center justify-center rounded-full border-2 ${selected ? 'border-ocean' : 'border-disabled'}`}>
        {selected && <View className="h-3.5 w-3.5 rounded-full bg-ocean" />}
      </View>
    </Pressable>
  )
}
