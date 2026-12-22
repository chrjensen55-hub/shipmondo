import { useEffect, useState } from 'react'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { Package } from 'lucide-react-native'
import { WizardScreen } from '@/components/WizardScreen'
import { CarrierLogo } from '@/components/CarrierLogo'
import { Button } from '@/components/Button'
import { PriceText } from '@/components/PriceText'
import { useWizard, CARRIERS, SERVICE_POINT_LABEL } from '@/lib/wizard-context'
import { useLocations } from '@/lib/location-context'
import { carrierOffered, carrierPercents, deliveryOn } from '@/lib/locationRules'
import { boxSizeFor, weightClasses } from '@/lib/carrierRates'
import { formatKg, formatPrice, formatWeightRange } from '@/lib/format'
import { localCountryName } from '@/lib/countryNames'
import { dialCodes, flagEmoji, joinPhone, splitPhone } from '@/lib/dialCodes'
import { api } from '@/lib/api'
import { explainError } from '@/lib/problems'
import { useLang, useLangCode } from '@/lib/i18n'
import { TABLET_MIN_WIDTH } from '@/lib/layout'
import { useTapOnce } from '@/lib/useTapOnce'
import type { PriceCheckOption, PriceCheckResult } from '@/lib/types'

const optionKey = (option: PriceCheckOption) => `${option.carrier}|${option.deliveryLocation}`

// The answer of the price check: what each carrier costs for each way of delivering, for the
// country and the weight chosen on the page before (/send/price). Tapping a price and Continue goes
// straight to the sender step: carrier, delivery and parcel are then chosen already, so those three
// steps are skipped. The recipient step opens with the country chosen here. Back, or the button in
// the box at the top, returns to the page before to choose another country or parcel size.
//
// The prices come from the server (/api/price-check): the standard price list with the prices this
// location has changed, the same as the review step is priced from. So the price shown here is the
// price the customer pays. Outside Denmark no pickup point is sold, so the list then only has home
// delivery and business. PostNord's price is the price list's; the other carriers cost it plus the
// percent the location has set for them.
export default function PriceListStep() {
  const router = useRouter()
  const params = useLocalSearchParams<{ country?: string; weight?: string }>()
  const { setDraft } = useWizard()
  const { activeLocation } = useLocations()
  const tr = useLang()
  const lang = useLangCode()
  const tablet = useWindowDimensions().width >= TABLET_MIN_WIDTH
  const tap = useTapOnce()

  // What was asked. It never changes while this page is open: another question opens a new page.
  const country = typeof params.country === 'string' && params.country ? params.country : 'DK'
  const weight = Number(params.weight)
  const asked = Number.isFinite(weight) && weight > 0

  const [answer, setAnswer] = useState<PriceCheckResult | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const [tries, setTries] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)

  useEffect(() => {
    if (!asked) return
    let wanted = true
    setAnswer(null)
    setFailure(null)
    // The prices this location has changed go along, and what each carrier costs more than
    // PostNord here, so the list shows what this shop charges.
    const changes = activeLocation.priceChanges
    const body = { originCountry: 'DK', destinationCountry: country, weight, ...(changes && Object.keys(changes).length ? { priceChanges: changes } : {}), carrierPercent: carrierPercents(activeLocation) }
    api<PriceCheckResult>('/api/price-check', { method: 'POST', body: JSON.stringify(body) }).then(
      (result) => {
        if (!wanted) return
        // Only the carriers this location offers, as on the first page, each with the delivery
        // choices it is sold with here.
        const options = result.options.filter((option) => carrierOffered(activeLocation, option.carrier) && deliveryOn(activeLocation, option.carrier, option.deliveryLocation))
        setAnswer({ options, reason: options.length ? undefined : (result.reason ?? 'no_carrier'), heaviest: result.heaviest })
      },
      (err) => {
        if (wanted) setFailure(err)
      },
    )
    return () => {
      wanted = false
    }
    // Asked again only for another try, or when the location's own prices or carriers were changed.
  }, [asked, country, weight, tries, activeLocation])

  // Opened without a question (it never is from the app's own buttons): back to the question.
  if (!asked) return <Redirect href="/send/price" />

  const chosenOption = answer?.options.find((option) => optionKey(option) === chosen)

  function goOn() {
    if (!chosenOption) return
    setDraft((d) => {
      // The recipient's country is the one the price was calculated for. The phone's country code
      // follows the country, as it does when the country is chosen on the recipient step.
      const sameCountry = d.recipient.country === country
      const phone = !sameCountry && dialCodes.some((code) => code.code === country) ? joinPhone(country, splitPhone(d.recipient.phone).local) : d.recipient.phone
      return {
        ...d,
        carrierName: chosenOption.carrier,
        deliveryLocation: chosenOption.deliveryLocation,
        // One parcel of the chosen weight class in its suggested box, so the review step charges
        // the weight class that was calculated here.
        parcels: [{ id: 'parcel-1', weight, ...boxSizeFor(weight) }],
        destinationCountry: country,
        recipient: sameCountry ? d.recipient : { ...d.recipient, country, phone },
        selectedQuoteId: undefined,
      }
    })
    router.push('/send/sender')
  }

  const countryName = localCountryName(country, lang)
  const classes = weightClasses(country)
  const range = formatWeightRange(lowerLimit(classes, weight), weight, lang)
  const box = boxSizeFor(weight)
  const loading = !answer && !failure
  // Always says why: no connection, the server failed, or Shipmondo is not set up.
  const error = failure ? explainError(failure, tr, tr.priceCheckError) : ''
  const hint = loading ? tr.priceCheckCalculating : answer?.options.length ? tr.priceCheckHintChoose : tr.priceCheckHintOther

  // The carriers in the order of the first page, each with its prices.
  const carriers = CARRIERS.map((carrier) => ({ name: carrier.name, options: (answer?.options ?? []).filter((option) => option.carrier === carrier.name) })).filter((carrier) => carrier.options.length > 0)

  function deliveryName(option: PriceCheckOption) {
    if (option.deliveryLocation === 'service_point') return SERVICE_POINT_LABEL[option.carrier] ?? tr.servicePointFallback
    return option.deliveryLocation === 'business' ? tr.businessDelivery : tr.homeDelivery
  }

  return (
    <WizardScreen
      title={tr.priceListTitle.replace('{country}', countryName)}
      subtitle={carriers.length > 0 ? tr.priceCheckPickOne : undefined}
      onContinue={goOn}
      continueDisabled={!chosenOption}
      continueHint={hint}
      error={error}
    >
      {/* What the prices are for, with the way back to choose something else. */}
      <View className="flex-row items-center gap-3 rounded-md border border-line bg-white p-3 sm:p-4">
        <Text className="text-2xl">{flagEmoji(country)}</Text>
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-bold text-ink sm:text-lg">{countryName}</Text>
          <View className="flex-row items-center gap-1.5">
            <Package size={16} color="#6B7280" strokeWidth={1.75} />
            <Text className="flex-1 text-sm text-muted sm:text-base">
              {range} · {tr.maxSizeLabel} {box.length}×{box.width}×{box.height} cm
            </Text>
          </View>
        </View>
        <Button label={tr.changeAction} variant="secondary" accessibilityLabel={tr.priceListChange} onPress={() => tap.run('change', () => router.back())} loading={tap.busy === 'change'} />
      </View>

      {loading ? (
        <View className="flex-row items-center justify-center gap-3 rounded-md border border-line bg-white p-6" accessibilityRole="progressbar">
          <ActivityIndicator size="small" color="#0B4F82" />
          <Text className="flex-shrink text-base font-medium text-ink">{tr.priceCheckCalculating}</Text>
        </View>
      ) : null}

      {failure ? <Button label={tr.priceListRetry} variant="secondary" size="lg" onPress={() => setTries((n) => n + 1)} /> : null}

      {answer && carriers.length === 0 ? (
        <View className="gap-1 rounded-sm bg-error-bg p-3.5">
          <Text className="text-sm font-medium text-error" accessibilityRole="alert">
            {answer.reason === 'no_price'
              ? `${tr.priceCheckNoPrice.replace('{country}', countryName)}${answer.heaviest ? ` ${tr.priceCheckHeaviest.replace('{kg}', formatKg(answer.heaviest, lang))}` : ''}`
              : tr.priceCheckNoCarrier.replace('{country}', countryName)}
          </Text>
        </View>
      ) : null}

      {carriers.map((carrier) => (
        <View key={carrier.name} className="flex-row items-center gap-3 rounded-md border border-line bg-white p-3 sm:gap-4 sm:p-4">
          <View className="w-[64px] items-center sm:w-[104px]">
            <CarrierLogo name={carrier.name} size={tablet ? 92 : 60} />
          </View>
          <View className="flex-1 gap-2" accessibilityRole="radiogroup" accessibilityLabel={carrier.name}>
            {carrier.options.map((option) => {
              const key = optionKey(option)
              const selected = chosen === key
              const name = deliveryName(option)
              const amount = formatPrice(option.price, lang)
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${carrier.name}, ${name}, ${amount} DKK`}
                  onPress={() => setChosen(key)}
                  className={`min-h-[56px] flex-row items-center gap-3 rounded-sm border-2 px-3 py-2 active:bg-cream ${selected ? 'border-ocean bg-mint' : 'border-line bg-white'}`}
                >
                  <View className={`h-6 w-6 items-center justify-center rounded-full border-2 ${selected ? 'border-ocean' : 'border-disabled'}`}>
                    {selected && <View className="h-3 w-3 rounded-full bg-ocean" />}
                  </View>
                  <Text className="flex-1 text-sm font-semibold text-ink sm:text-base">{name}</Text>
                  {/* Never a plain text: "DKK" went missing on a shop tablet (see PriceText). */}
                  <PriceText amount={amount} />
                </Pressable>
              )
            })}
          </View>
        </View>
      ))}
    </WizardScreen>
  )
}

// The lower limit of a weight class: the class below it, or 0 for the lightest.
function lowerLimit(classes: number[], max: number): number {
  const index = classes.indexOf(max)
  return index > 0 ? classes[index - 1] : 0
}
