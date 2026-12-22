import { useState } from 'react'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Calculator } from 'lucide-react-native'
import { WizardScreen } from '@/components/WizardScreen'
import { CountryField } from '@/components/CountryField'
import { WeightTiles } from '@/components/WeightTiles'
import { useWizard } from '@/lib/wizard-context'
import { weightClasses } from '@/lib/carrierRates'
import { useLang } from '@/lib/i18n'

// The price check, opened from the card under the carriers on the first page. It is two pages:
//
// 1. This page, the question: the customer chooses the country and the weight. The weight is chosen
//    on the same tiles as on the parcel step, with the largest box of each weight class.
// 2. /send/prices, the answer: what each carrier costs for each way of delivering.
//
// The only way forward from this page is Calculate price. It takes the place of Continue in the bar
// at the bottom, is orange instead of blue, and moves gently once a weight is chosen, so the
// customer is never left looking for what to tap. Back from the answer returns here with the
// country and the weight still chosen, to try another parcel size.
export default function PriceCheckStep() {
  const router = useRouter()
  const { draft } = useWizard()
  const tr = useLang()

  const [country, setCountry] = useState(draft.destinationCountry || 'DK')
  const [weight, setWeight] = useState<number | null>(null)
  const ready = weight !== null

  function changeCountry(code: string) {
    setCountry(code)
    // The heaviest weight class differs between countries (35 kg or 31.5 kg).
    if (weight !== null && !weightClasses(code).includes(weight)) setWeight(null)
  }

  function calculate() {
    if (weight === null) return
    router.push({ pathname: '/send/prices', params: { country, weight: String(weight) } })
  }

  return (
    <WizardScreen
      title={tr.priceCheckTitle}
      subtitle={tr.priceCheckSubtitle}
      onContinue={calculate}
      continueLabel={tr.priceCheckCalculate}
      continueVariant="accent"
      continueIcon={<Calculator size={22} color={ready ? '#0F1E33' : '#ffffff'} strokeWidth={2} />}
      continuePulse={ready}
      continueDisabled={!ready}
      continueHint={tr.priceCheckHintWeight}
    >
      <CountryField label={tr.recipientCountryLabel} value={country} onChange={changeCountry} />

      <View className="gap-3.5 rounded-md border border-line bg-white p-4">
        <Text className="text-base font-bold text-ink">{tr.priceCheckWeightLabel}</Text>
        <WeightTiles classes={weightClasses(country)} selected={weight} onChoose={setWeight} />
      </View>
    </WizardScreen>
  )
}
