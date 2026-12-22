import { useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { Pressable, Text, View, useWindowDimensions, type ScrollView } from 'react-native'
import { WizardScreen } from '@/components/WizardScreen'
import { CountryField } from '@/components/CountryField'
import { CarrierLogo } from '@/components/CarrierLogo'
import { Button } from '@/components/Button'
import { useWizard, CARRIERS, SERVICE_POINT_LABEL } from '@/lib/wizard-context'
import { useLocations } from '@/lib/location-context'
import { boxSizeFor, weightClasses } from '@/lib/carrierRates'
import { formatKg, formatPrice, formatWeightRange } from '@/lib/format'
import { localCountryName } from '@/lib/countryNames'
import { dialCodes, joinPhone, splitPhone } from '@/lib/dialCodes'
import { api } from '@/lib/api'
import { explainError } from '@/lib/problems'
import { useLang, useLangCode } from '@/lib/i18n'
import { TABLET_MIN_WIDTH } from '@/lib/layout'
import type { PriceCheckOption, PriceCheckResult } from '@/lib/types'

// The answer on screen, with the country and weight it was asked for.
type Answer = PriceCheckResult & { country: string; weight: number }

const optionKey = (option: PriceCheckOption) => `${option.carrier}|${option.deliveryLocation}`

// The price check, opened from the card under the carriers on the first page. The customer chooses
// a country and a weight on this one page and taps Calculate. The list then shows what each
// carrier costs for each way of delivering. Tapping a price and Continue goes straight to the
// sender step: carrier, delivery and parcel are then chosen already, so those three steps are
// skipped. The recipient step opens with the country chosen here.
//
// The prices come from the server (/api/price-check): the standard price list with the prices this
// location has changed, the same as the review step is priced from. So the price shown here is the
// price the customer pays. Outside Denmark no pickup point is sold, so the list then only has home
// delivery and business.
export default function PriceCheckStep() {
  const router = useRouter()
  const { draft, setDraft } = useWizard()
  const { activeLocation } = useLocations()
  const tr = useLang()
  const lang = useLangCode()
  const tablet = useWindowDimensions().width >= TABLET_MIN_WIDTH

  const [country, setCountry] = useState(draft.destinationCountry || 'DK')
  const [weight, setWeight] = useState<number | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Set the moment Calculate is tapped, so two quick taps ask for the price once.
  const asking = useRef(false)
  // Counts the questions, so an answer to an earlier country or weight is never shown.
  const question = useRef(0)

  const scroll = useRef<ScrollView | null>(null)
  const viewHeight = useRef(0)
  const contentHeight = useRef(0)
  const scrollToAnswer = useRef(false)

  const classes = weightClasses(country)

  // A new country or weight makes the prices on screen wrong, so they are taken away at once.
  function forget() {
    question.current += 1
    setAnswer(null)
    setChosen(null)
    setError('')
  }

  function changeCountry(code: string) {
    setCountry(code)
    // The heaviest weight class differs between countries (35 kg or 31.5 kg).
    if (weight !== null && !weightClasses(code).includes(weight)) setWeight(null)
    forget()
  }

  function changeWeight(kg: number) {
    setWeight(kg)
    forget()
  }

  async function calculate() {
    if (weight === null || asking.current) return
    asking.current = true
    const asked = ++question.current
    setLoading(true)
    setError('')
    try {
      // The prices this location has changed go along, so the list shows what this shop charges.
      const changes = activeLocation.priceChanges
      const body = { originCountry: 'DK', destinationCountry: country, weight, ...(changes && Object.keys(changes).length ? { priceChanges: changes } : {}) }
      const result = await api<PriceCheckResult>('/api/price-check', { method: 'POST', body: JSON.stringify(body) })
      if (asked !== question.current) return
      // Only the carriers this location offers, as on the first page.
      const offered: string[] = CARRIERS.filter((c) => activeLocation.carriers[c.name] !== false).map((c) => c.name)
      const options = result.options.filter((option) => offered.includes(option.carrier))
      const reason = options.length ? undefined : (result.reason ?? 'no_carrier')
      scrollToAnswer.current = true
      setAnswer({ country, weight, options, reason, heaviest: result.heaviest })
    } catch (err) {
      // Always says why: no connection, the server failed, or Shipmondo is not set up.
      if (asked === question.current) setError(explainError(err, tr, tr.priceCheckError))
    } finally {
      asking.current = false
      setLoading(false)
    }
  }

  // The answer appears under the Calculate button. On a small screen that is below the fold, so
  // the page scrolls down to it (never further than the page goes).
  function showAnswer(y: number) {
    if (!scrollToAnswer.current) return
    scrollToAnswer.current = false
    setTimeout(() => {
      const furthest = Math.max(0, contentHeight.current - viewHeight.current)
      scroll.current?.scrollTo({ y: Math.min(Math.max(0, y), furthest), animated: true })
    }, 80)
  }

  const chosenOption = answer?.options.find((option) => optionKey(option) === chosen)

  function goOn() {
    if (!answer || !chosenOption) return
    setDraft((d) => {
      // The recipient's country is the one the price was calculated for. The phone's country code
      // follows the country, as it does when the country is chosen on the recipient step.
      const sameCountry = d.recipient.country === answer.country
      const phone = !sameCountry && dialCodes.some((code) => code.code === answer.country) ? joinPhone(answer.country, splitPhone(d.recipient.phone).local) : d.recipient.phone
      return {
        ...d,
        carrierName: chosenOption.carrier,
        deliveryLocation: chosenOption.deliveryLocation,
        // One parcel of the chosen weight class in its suggested box, so the review step charges
        // the weight class that was calculated here.
        parcels: [{ id: 'parcel-1', weight: answer.weight, ...boxSizeFor(answer.weight) }],
        destinationCountry: answer.country,
        recipient: sameCountry ? d.recipient : { ...d.recipient, country: answer.country, phone },
        selectedQuoteId: undefined,
      }
    })
    router.push('/send/sender')
  }

  const countryName = localCountryName(answer?.country ?? country, lang)
  const answerWeight = answer ? formatWeightRange(lowerLimit(weightClasses(answer.country), answer.weight), answer.weight, lang) : ''
  const hint = chosenOption ? undefined : weight === null ? tr.priceCheckHintWeight : !answer ? tr.priceCheckHintCalculate : answer.options.length ? tr.priceCheckHintChoose : tr.priceCheckHintOther

  // The carriers in the order of the first page, each with its prices.
  const carriers = CARRIERS.map((carrier) => ({ name: carrier.name, options: (answer?.options ?? []).filter((option) => option.carrier === carrier.name) })).filter((carrier) => carrier.options.length > 0)

  function deliveryName(option: PriceCheckOption) {
    if (option.deliveryLocation === 'service_point') return SERVICE_POINT_LABEL[option.carrier] ?? tr.servicePointFallback
    return option.deliveryLocation === 'business' ? tr.businessDelivery : tr.homeDelivery
  }

  return (
    <WizardScreen
      title={tr.priceCheckTitle}
      subtitle={tr.priceCheckSubtitle}
      onContinue={goOn}
      continueDisabled={!chosenOption}
      continueHint={hint}
      error={error}
      scrollViewRef={scroll}
      onLayout={(e) => {
        viewHeight.current = e.nativeEvent.layout.height
      }}
      onContentSizeChange={(_width, height) => {
        contentHeight.current = height
      }}
    >
      <CountryField label={tr.recipientCountryLabel} value={country} onChange={changeCountry} />

      <View className="gap-1.5">
        <Text className="text-[13px] font-medium text-ink">{tr.priceCheckWeightLabel}</Text>
        <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
          {classes.map((max, i) => {
            const selected = weight === max
            const range = formatWeightRange(i === 0 ? 0 : classes[i - 1], max, lang)
            return (
              <Pressable
                key={max}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={range}
                onPress={() => changeWeight(max)}
                // Three in a row on a phone. On a tablet five in a row, filling the row to both edges.
                className={`min-h-[56px] w-[31%] items-center justify-center rounded-md border-2 px-1 active:bg-line sm:flex-grow sm:basis-[18%] ${selected ? 'border-ocean bg-mint' : 'border-line bg-white'}`}
              >
                <Text className={`text-center text-sm font-bold sm:text-base ${selected ? 'text-ocean' : 'text-ink'}`}>{range}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      {answer ? (
        <View className="gap-3" onLayout={(e) => showAnswer(e.nativeEvent.layout.y)}>
          <View className="gap-0.5">
            <Text className="text-lg font-bold text-ink sm:text-xl" accessibilityRole="header">
              {tr.priceCheckResults.replace('{country}', countryName).replace('{weight}', answerWeight)}
            </Text>
            {carriers.length > 0 ? <Text className="text-sm text-muted sm:text-base">{tr.priceCheckPickOne}</Text> : null}
          </View>

          {carriers.length === 0 ? (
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
                  const price = `${formatPrice(option.price, lang)} DKK`
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${carrier.name}, ${name}, ${price}`}
                      onPress={() => setChosen(key)}
                      className={`min-h-[56px] flex-row items-center gap-3 rounded-sm border-2 px-3 py-2 active:bg-cream ${selected ? 'border-ocean bg-mint' : 'border-line bg-white'}`}
                    >
                      <View className={`h-6 w-6 items-center justify-center rounded-full border-2 ${selected ? 'border-ocean' : 'border-disabled'}`}>
                        {selected && <View className="h-3 w-3 rounded-full bg-ocean" />}
                      </View>
                      <Text className="flex-1 text-sm font-semibold text-ink sm:text-base">{name}</Text>
                      <Text className="text-base font-bold text-ocean sm:text-xl">{price}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Button label={loading ? tr.priceCheckCalculating : tr.priceCheckCalculate} size="lg" onPress={calculate} disabled={weight === null} loading={loading} />
      )}
    </WizardScreen>
  )
}

// The lower limit of a weight class: the class below it, or 0 for the lightest.
function lowerLimit(classes: number[], max: number): number {
  const index = classes.indexOf(max)
  return index > 0 ? classes[index - 1] : 0
}
