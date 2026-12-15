import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleCheck, TriangleAlert } from 'lucide-react-native'
import { Button } from '@/components/Button'
import { TextField } from '@/components/TextField'
import { Toggle } from '@/components/Toggle'
import { CarrierLogo } from '@/components/CarrierLogo'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useLocations } from '@/lib/location-context'
import { ApiError } from '@/lib/api'
import { fetchAgreements } from '@/lib/agreements'
import { CONTENT_MAX_WIDTH, PADDED_MAX_WIDTH } from '@/lib/layout'
import { ABROAD_ZONES, ZONE_COUNTRIES, type AbroadZone } from '@/lib/abroadRates'
import { englishCountryName } from '@/lib/countryNames'
import {
  CARRIER_NAMES,
  abroadPriceProblems,
  abroadRatesFor,
  agreementWarning,
  hasOwnAbroadRates,
  hasOwnRates,
  priceProblems,
  ratesFor,
  sameSettings,
  withAbroadPrice,
  withAgreementsFromShipmondo,
  withOwnAbroadRates,
  withOwnAgreement,
  withOwnRates,
  withPrice,
  withoutOwnAbroadRates,
  withoutOwnRates,
  type AbroadPriceProblem,
  type AgreementStatuses,
  type CarrierName,
  type LocationConfig,
  type PriceColumn,
  type PriceProblem,
} from '@/lib/locationRules'

// Admin → Settings → Location. The list picks the location this tablet stands in. The editor sets,
// for that location: which carriers the customers see, whether each carrier is booked on the
// shop's own agreement or on Shipmondo's, and the prices. There are two price lists, Denmark and
// Abroad (one price per zone and weight class). Each has one standard list, plus a list of its own
// for any carrier that is priced differently. Nothing counts until Save is pressed, except the
// agreement switches that are filled in from Shipmondo the first time (see askShipmondo).

type PriceList = 'standard' | CarrierName
type PriceArea = 'denmark' | 'abroad'
type Check = { state: 'asking' | 'done' | 'failed' | 'not_set_up'; statuses: AgreementStatuses }

const COLUMN_LABEL: Record<PriceColumn, string> = { service_point: 'Pickup point', home: 'Home & Business' }

// The zones of the abroad price list, in the order of its columns. The short form stands above a
// price field, where three fields share a row on a tablet.
const ZONE_NAME: Record<AbroadZone, string> = {
  europe1: 'Europe 1',
  europe2: 'Europe 2',
  norway_switzerland_liechtenstein: 'Norway, Switzerland and Liechtenstein',
  rest_of_world: 'Rest of world',
  faroe_islands: 'Faroe Islands',
  greenland: 'Greenland',
}
const ZONE_SHORT: Record<AbroadZone, string> = { ...ZONE_NAME, norway_switzerland_liechtenstein: 'Norway, CH, LI' }

// The countries of the three zones that hold more than one country, by name. Worked out once.
const namesIn = (zone: 'europe1' | 'europe2' | 'norway_switzerland_liechtenstein') =>
  ZONE_COUNTRIES[zone]
    .map(englishCountryName)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .join(', ')
const ZONE_HELP: { zone: AbroadZone; text: string }[] = [
  { zone: 'europe1', text: namesIn('europe1') },
  { zone: 'europe2', text: namesIn('europe2') },
  { zone: 'norway_switzerland_liechtenstein', text: 'These three countries have a price column of their own.' },
  { zone: 'faroe_islands', text: 'A price column of its own.' },
  { zone: 'greenland', text: 'A price column of its own.' },
  { zone: 'rest_of_world', text: 'Every country that is not named above, for example the USA, Canada, Australia, China and Japan.' },
]

const listNames = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

function describeProblem(problem: PriceProblem): string {
  return `${problem.list === 'standard' ? 'Standard prices' : `${problem.list} prices`} for Denmark, ${problem.from} – ${problem.to} kg, ${COLUMN_LABEL[problem.column]}`
}

function describeAbroadProblem(problem: AbroadPriceProblem): string {
  return `${problem.list === 'standard' ? 'Standard prices' : `${problem.list} prices`} for abroad, ${problem.from} – ${problem.to} kg, ${ZONE_NAME[problem.zone]}`
}

// "Prices: …" under a carrier: which of the two lists are the carrier's own.
function pricesLine(name: CarrierName, ownDenmark: boolean, ownAbroad: boolean): string {
  if (ownDenmark && ownAbroad) return `${name}'s own prices`
  if (!ownDenmark && !ownAbroad) return 'the standard prices'
  return ownDenmark ? `${name}'s own prices in Denmark, the standard prices abroad` : `the standard prices in Denmark, ${name}'s own prices abroad`
}

export default function LocationScreen() {
  const router = useRouter()
  const { locations, activeLocationId, selectActiveLocation } = useLocations()
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = locations.find((location) => location.id === editingId)

  async function openLocation(location: LocationConfig) {
    await selectActiveLocation(location.id)
    setEditingId(location.id)
  }

  if (editing) return <LocationEditor key={editing.id} saved={editing} onClose={() => setEditingId(null)} />

  return (
    <SafeAreaView className="flex-1 bg-cream" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="p-5 pb-10">
        <View className={`w-full ${CONTENT_MAX_WIDTH} gap-3 self-center`}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8} className="flex-row items-center gap-1 self-start py-1 active:opacity-60">
            <ChevronLeft size={18} color="#0B4F82" />
            <Text className="text-base font-semibold text-ocean">Settings</Text>
          </Pressable>
          <Text className="text-[28px] font-semibold text-ink" accessibilityRole="header">
            Locations
          </Text>
          <Text className="-mt-1 text-sm text-muted">Pick the location this tablet stands in. That opens its carriers, agreements and prices.</Text>
          {locations.map((location) => {
            const active = location.id === activeLocationId
            const carriersOn = CARRIER_NAMES.filter((name) => location.carriers[name]).length
            const ownAgreements = CARRIER_NAMES.filter((name) => location.ownAgreement?.[name])
            const ownPrices = CARRIER_NAMES.filter((name) => hasOwnRates(location, name) || hasOwnAbroadRates(location, name))
            return (
              <Pressable
                key={location.id}
                accessibilityRole="button"
                onPress={() => openLocation(location)}
                className={`min-h-[64px] flex-row items-center justify-between gap-3 rounded-md border-2 p-4 active:bg-cream ${active ? 'border-ocean bg-mint' : 'border-line bg-white'}`}
              >
                <View className="flex-1 gap-0.5">
                  <Text className="text-base font-bold text-ink">{location.name}</Text>
                  <Text className="text-sm text-muted">
                    {carriersOn} of {CARRIER_NAMES.length} carriers on
                    {ownAgreements.length ? ` · Own agreement: ${ownAgreements.join(', ')}` : ''}
                    {ownPrices.length ? ` · Own prices: ${ownPrices.join(', ')}` : ''}
                  </Text>
                </View>
                {active && (
                  <View className="rounded-full bg-ocean px-2.5 py-1">
                    <Text className="text-xs font-bold text-white">Active</Text>
                  </View>
                )}
                <ChevronRight size={20} color="#6B7280" />
              </Pressable>
            )
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function LocationEditor({ saved, onClose }: { saved: LocationConfig; onClose: () => void }) {
  const { saveLocation } = useLocations()
  const [draft, setDraft] = useState<LocationConfig>(saved)
  const [priceList, setPriceList] = useState<PriceList>('standard')
  const [area, setArea] = useState<PriceArea>('denmark')
  const [zonesOpen, setZonesOpen] = useState(false)
  const [check, setCheck] = useState<Check>({ state: 'asking', statuses: {} })
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [askLeave, setAskLeave] = useState(false)
  const [askStandard, setAskStandard] = useState<{ carrier: CarrierName; area: PriceArea } | null>(null)

  // The newest saved version and save function, for the answer from Shipmondo that arrives later.
  const savedRef = useRef(saved)
  const saveRef = useRef(saveLocation)
  useEffect(() => {
    savedRef.current = saved
    saveRef.current = saveLocation
  }, [saved, saveLocation])
  const onScreen = useRef(true)
  useEffect(() => {
    onScreen.current = true
    return () => {
      onScreen.current = false
    }
  }, [])

  const dirty = !sameSettings(draft, saved)
  const problems = priceProblems(draft)
  const abroadProblems = abroadPriceProblems(draft)
  const problemCount = problems.length + abroadProblems.length

  // What Shipmondo says about each carrier on this tablet's account. The first time a location is
  // opened, the carriers nobody has chosen for yet get their switch from the answer (own agreement
  // found → on, not found → off) and that is saved at once, so the location books the same way
  // as before the switches existed. A choice that was made by hand is never changed.
  // Asked once when the location opens, and again when "Try again" is pressed.
  useEffect(() => {
    let wanted = true
    fetchAgreements().then(
      async (statuses) => {
        if (!wanted) return
        const filled = withAgreementsFromShipmondo(savedRef.current, statuses)
        if (filled !== savedRef.current) await saveRef.current(filled)
        if (!wanted) return
        setDraft((current) => withAgreementsFromShipmondo(current, statuses))
        setCheck({ state: 'done', statuses })
      },
      (err) => {
        if (wanted) setCheck({ state: err instanceof ApiError && err.code === 'SHIPMONDO_NOT_CONFIGURED' ? 'not_set_up' : 'failed', statuses: {} })
      },
    )
    return () => {
      wanted = false
    }
  }, [attempt])

  function askAgain() {
    setCheck({ state: 'asking', statuses: {} })
    setAttempt((n) => n + 1)
  }

  const leave = useCallback(() => {
    if (dirty) setAskLeave(true)
    else onClose()
  }, [dirty, onClose])

  // The tablet's own back button goes back to the list of locations, like the link at the top.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      leave()
      return true
    })
    return () => subscription.remove()
  }, [leave])

  async function save() {
    if (!dirty || problemCount || saving) return
    setSaving(true)
    try {
      await saveLocation(draft)
    } finally {
      if (onScreen.current) setSaving(false)
    }
  }

  // The price list on screen: Denmark or abroad, and the standard list or one carrier's.
  const hasOwn = (name: CarrierName) => (area === 'denmark' ? hasOwnRates(draft, name) : hasOwnAbroadRates(draft, name))
  const listHasProblem = (list: PriceList) => (area === 'denmark' ? problems.some((p) => p.list === list) : abroadProblems.some((p) => p.list === list))
  const where = area === 'denmark' ? 'in Denmark' : 'abroad'
  const standardUsers = CARRIER_NAMES.filter((name) => !hasOwn(name))
  const selectedHasOwn = priceList !== 'standard' && hasOwn(priceList)
  const shownRates = priceList === 'standard' ? draft.rates : ratesFor(draft, priceList)
  const shownAbroadRates = priceList === 'standard' ? draft.abroadRates : abroadRatesFor(draft, priceList)
  const editable = priceList === 'standard' || selectedHasOwn

  const firstProblem = problems.length ? describeProblem(problems[0]) : abroadProblems.length ? describeAbroadProblem(abroadProblems[0]) : ''
  const status = problemCount
    ? { tone: 'error' as const, text: `A price is missing: ${firstProblem}${problemCount > 1 ? `, and ${problemCount - 1} more` : ''}.` }
    : dirty
      ? { tone: 'muted' as const, text: 'You have changes that are not saved yet.' }
      : { tone: 'success' as const, text: 'Everything is saved on this tablet.' }

  const footer = (
    <View className="border-t border-line bg-white">
      <View className={`w-full ${PADDED_MAX_WIDTH} gap-2 self-center px-5 pb-4 pt-3`}>
        <Text accessibilityRole={status.tone === 'error' ? 'alert' : 'text'} className={`text-sm font-medium ${status.tone === 'error' ? 'text-error' : status.tone === 'success' ? 'text-success' : 'text-muted'}`}>
          {status.text}
        </Text>
        <Button label={dirty ? 'Save changes' : 'Saved'} size="lg" loading={saving} disabled={!dirty || problemCount > 0} onPress={save} />
      </View>
    </View>
  )

  return (
    <KeyboardAwareScreen footer={footer} contentContainerClassName="p-5 pb-8">
      <View className={`w-full ${CONTENT_MAX_WIDTH} gap-4 self-center`}>
        <Pressable accessibilityRole="button" onPress={leave} hitSlop={8} className="flex-row items-center gap-1 self-start py-1 active:opacity-60">
          <ChevronLeft size={18} color="#0B4F82" />
          <Text className="text-base font-semibold text-ocean">All locations</Text>
        </Pressable>
        <View className="gap-1">
          <View className="flex-row flex-wrap items-center gap-2.5">
            <Text className="text-[28px] font-semibold text-ink" accessibilityRole="header">
              {draft.name}
            </Text>
            <View className="rounded-full bg-ocean px-2.5 py-1">
              <Text className="text-xs font-bold text-white">Active</Text>
            </View>
          </View>
          <Text className="text-sm text-muted">This tablet now works for this location. Customers see only the carriers and prices set here.</Text>
        </View>

        <View className="gap-3 rounded-md border border-line bg-white p-4">
          <View className="gap-1">
            <Text className="text-lg font-bold text-ink">Carriers and agreements</Text>
            <Text className="text-sm text-muted">
              Own agreement on: parcels are booked on this shop&apos;s own agreement with the carrier, as it is set up in Shipmondo. Off: they are booked on Shipmondo&apos;s agreement.
            </Text>
          </View>
          <CheckLine check={check} onRetry={askAgain} />
          {CARRIER_NAMES.map((name) => (
            <CarrierCard
              key={name}
              name={name}
              shown={draft.carriers[name]}
              ownAgreement={draft.ownAgreement?.[name]}
              ownPrices={hasOwnRates(draft, name)}
              ownAbroadPrices={hasOwnAbroadRates(draft, name)}
              check={check}
              onShown={(shown) => setDraft((current) => ({ ...current, carriers: { ...current.carriers, [name]: shown } }))}
              onOwnAgreement={(own) => setDraft((current) => withOwnAgreement(current, name, own))}
            />
          ))}
        </View>

        <View className="gap-3 rounded-md border border-line bg-white p-4">
          <View className="gap-1">
            <Text className="text-lg font-bold text-ink">Prices (DKK)</Text>
            <Text className="text-sm text-muted">There are two price lists: one for parcels inside Denmark and one for parcels to other countries. Choose the list to see and change.</Text>
          </View>
          <View className="flex-row gap-2.5" accessibilityRole="tablist">
            {(['denmark', 'abroad'] as PriceArea[]).map((value) => {
              const selected = value === area
              const missing = value === 'denmark' ? problems.length > 0 : abroadProblems.length > 0
              return (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={value === 'denmark' ? 'Prices in Denmark' : 'Prices abroad'}
                  onPress={() => setArea(value)}
                  className={`min-h-[60px] flex-1 justify-center gap-0.5 rounded-md border-2 px-3.5 py-2 ${selected ? 'border-ocean bg-mint' : missing ? 'border-error bg-white' : 'border-line bg-white active:bg-cream'}`}
                >
                  <Text className={`text-base font-bold ${selected ? 'text-ocean' : 'text-ink'}`}>{value === 'denmark' ? 'Denmark' : 'Abroad'}</Text>
                  <Text className="text-xs text-muted">{value === 'denmark' ? 'Parcels inside Denmark' : 'Parcels to other countries'}</Text>
                </Pressable>
              )
            })}
          </View>

          <Text className="text-sm text-muted">
            {area === 'denmark'
              ? 'The standard prices apply to every carrier. Choose a carrier to give it prices of its own.'
              : 'One price per zone and weight class, the same for pickup point, home and business. The customer pays the price of the zone the recipient’s country is in. The standard prices apply to every carrier. Choose a carrier to give it prices of its own.'}
          </Text>
          <View className="flex-row flex-wrap gap-2" accessibilityRole="tablist">
            {(['standard', ...CARRIER_NAMES] as PriceList[]).map((list) => {
              const selected = list === priceList
              const own = list !== 'standard' && hasOwn(list)
              const missing = listHasProblem(list)
              return (
                <Pressable
                  key={list}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={list === 'standard' ? `Standard prices ${where}` : `${list}${own ? `, own prices ${where}` : `, standard prices ${where}`}`}
                  onPress={() => setPriceList(list)}
                  className={`min-h-[44px] flex-row items-center gap-1.5 rounded-full border-[1.5px] px-4 ${selected ? 'border-ocean bg-ocean' : missing ? 'border-error bg-white' : 'border-line bg-white active:bg-cream'}`}
                >
                  <Text className={`text-[15px] font-semibold ${selected ? 'text-white' : 'text-ink'}`}>{list === 'standard' ? 'Standard' : list}</Text>
                  {own ? <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-ocean'}`}>own prices</Text> : null}
                </Pressable>
              )
            })}
          </View>

          {priceList === 'standard' ? (
            <Text className="text-sm text-body">
              {standardUsers.length === CARRIER_NAMES.length
                ? `Used by all carriers ${where}.`
                : standardUsers.length
                  ? `Used ${where} by ${listNames(standardUsers)}.`
                  : `Not used ${where} right now: every carrier has prices of its own.`}
            </Text>
          ) : selectedHasOwn ? (
            <View className="gap-2.5">
              <Text className="text-sm text-body">
                {priceList} has prices of its own {where}. The standard prices do not apply to it.
              </Text>
              <View className="self-start">
                <Button label={`Use the standard prices ${where} for ${priceList}`} variant="secondary" onPress={() => setAskStandard({ carrier: priceList, area })} />
              </View>
            </View>
          ) : (
            <View className="gap-2.5">
              <Text className="text-sm text-body">
                {priceList} uses the standard prices {where}, shown below.
              </Text>
              <View className="self-start">
                <Button
                  label={`Give ${priceList} its own prices ${where}`}
                  variant="secondary"
                  onPress={() => setDraft((current) => (area === 'denmark' ? withOwnRates(current, priceList) : withOwnAbroadRates(current, priceList)))}
                />
              </View>
            </View>
          )}

          {area === 'denmark'
            ? shownRates.map((bracket, i) => {
                const from = i === 0 ? 0 : shownRates[i - 1].maxWeight
                const missing = (column: PriceColumn) => (editable && problems.some((p) => p.list === priceList && p.to === bracket.maxWeight && p.column === column) ? 'Type a price' : undefined)
                const change = (column: PriceColumn) => (value: string) => setDraft((current) => withPrice(current, priceList, i, column, Number(value.replace(/[^0-9]/g, '')) || 0))
                return (
                  <View key={bracket.maxWeight} className="gap-2 rounded-sm border border-line bg-cream p-3.5">
                    <Text className="text-sm font-bold text-ink">
                      {from} – {bracket.maxWeight} kg
                    </Text>
                    <View className="flex-row gap-3">
                      <View className="flex-1">
                        <TextField
                          label="Pickup point"
                          accessibilityLabel={`Pickup point, ${from} to ${bracket.maxWeight} kg`}
                          keyboardType="number-pad"
                          editable={editable && bracket.service_point !== null}
                          value={bracket.service_point ? String(bracket.service_point) : ''}
                          placeholder={bracket.service_point === null ? 'Not offered' : undefined}
                          error={bracket.service_point === null ? undefined : missing('service_point')}
                          onChangeText={change('service_point')}
                        />
                      </View>
                      <View className="flex-1">
                        <TextField
                          label="Home & Business"
                          accessibilityLabel={`Home and Business, ${from} to ${bracket.maxWeight} kg`}
                          keyboardType="number-pad"
                          editable={editable}
                          value={bracket.home ? String(bracket.home) : ''}
                          error={missing('home')}
                          onChangeText={change('home')}
                        />
                      </View>
                    </View>
                  </View>
                )
              })
            : shownAbroadRates.map((bracket, i) => {
                const from = i === 0 ? 0 : shownAbroadRates[i - 1].maxWeight
                return (
                  <View key={bracket.maxWeight} className="gap-2 rounded-sm border border-line bg-cream p-3.5">
                    <Text className="text-sm font-bold text-ink">
                      {from} – {bracket.maxWeight} kg
                    </Text>
                    {/* One field per zone: two in a row on a phone, three on a tablet. */}
                    <View className="flex-row flex-wrap gap-x-3 gap-y-2.5">
                      {ABROAD_ZONES.map((zone) => (
                        <View key={zone} className="flex-grow basis-[46%] sm:basis-[30%]">
                          <TextField
                            label={ZONE_SHORT[zone]}
                            accessibilityLabel={`${ZONE_NAME[zone]}, ${from} to ${bracket.maxWeight} kg`}
                            keyboardType="number-pad"
                            editable={editable}
                            value={bracket.prices[zone] ? String(bracket.prices[zone]) : ''}
                            error={editable && abroadProblems.some((p) => p.list === priceList && p.to === bracket.maxWeight && p.zone === zone) ? 'Type a price' : undefined}
                            onChangeText={(value: string) => setDraft((current) => withAbroadPrice(current, priceList, i, zone, Number(value.replace(/[^0-9]/g, '')) || 0))}
                          />
                        </View>
                      ))}
                    </View>
                  </View>
                )
              })}

          {area === 'abroad' ? (
            <View className="gap-2.5">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: zonesOpen }}
                onPress={() => setZonesOpen((open) => !open)}
                className="min-h-[48px] flex-row items-center justify-between gap-2 rounded-sm bg-cream px-3.5 py-2.5 active:opacity-70"
              >
                <Text className="flex-1 text-sm font-semibold text-ocean">Which countries are in each zone?</Text>
                {zonesOpen ? <ChevronUp size={18} color="#0B4F82" /> : <ChevronDown size={18} color="#0B4F82" />}
              </Pressable>
              {zonesOpen ? (
                <View className="gap-3 rounded-sm border border-line bg-white p-3.5">
                  {ZONE_HELP.map(({ zone, text }) => (
                    <View key={zone} className="gap-0.5">
                      <Text className="text-sm font-bold text-ink">{ZONE_NAME[zone]}</Text>
                      <Text className="text-sm text-body">{text}</Text>
                    </View>
                  ))}
                  <Text className="text-sm text-muted">The customer chooses the country on the recipient step. The price is then taken from that country&apos;s zone and shown on the review step.</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      <ConfirmDialog
        visible={askLeave}
        title="Leave without saving?"
        message={`Your changes to ${draft.name} are not saved yet.`}
        cancelLabel="Keep editing"
        confirmLabel="Leave"
        onCancel={() => setAskLeave(false)}
        onConfirm={() => {
          setAskLeave(false)
          onClose()
        }}
      />
      <ConfirmDialog
        visible={askStandard !== null}
        title={`Use the standard prices ${askStandard?.area === 'abroad' ? 'abroad' : 'in Denmark'} for ${askStandard?.carrier ?? ''}?`}
        message={`The ${askStandard?.area === 'abroad' ? 'abroad' : 'Denmark'} prices typed for ${askStandard?.carrier ?? ''} are removed, and it follows the standard prices again.`}
        cancelLabel="Cancel"
        confirmLabel="Use standard prices"
        onCancel={() => setAskStandard(null)}
        onConfirm={() => {
          const asked = askStandard
          setAskStandard(null)
          if (asked) setDraft((current) => (asked.area === 'abroad' ? withoutOwnAbroadRates(current, asked.carrier) : withoutOwnRates(current, asked.carrier)))
        }}
      />
    </KeyboardAwareScreen>
  )
}

// One line for the whole card while Shipmondo is being asked, or when it could not be asked.
function CheckLine({ check, onRetry }: { check: Check; onRetry: () => void }) {
  if (check.state === 'done') return null
  if (check.state === 'asking') {
    return (
      <View className="flex-row items-center gap-2 rounded-sm bg-cream p-3">
        <ActivityIndicator size="small" color="#0B4F82" />
        <Text className="flex-1 text-sm text-body">Asking Shipmondo which agreements this account has…</Text>
      </View>
    )
  }
  return (
    <View className="gap-2 rounded-sm bg-cream p-3">
      <Text className="text-sm text-body">
        {check.state === 'not_set_up'
          ? 'Shipmondo is not set up on this tablet yet, so the agreements cannot be checked. Add the Shipmondo API details in Settings first.'
          : 'Could not ask Shipmondo which agreements this account has. Check the internet connection. The switches still work.'}
      </Text>
      {check.state === 'failed' ? (
        <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8} className="self-start py-1 active:opacity-60">
          <Text className="text-sm font-semibold text-ocean">Try again</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function CarrierCard({
  name,
  shown,
  ownAgreement,
  ownPrices,
  ownAbroadPrices,
  check,
  onShown,
  onOwnAgreement,
}: {
  name: CarrierName
  shown: boolean
  ownAgreement: boolean | undefined
  ownPrices: boolean
  ownAbroadPrices: boolean
  check: Check
  onShown: (shown: boolean) => void
  onOwnAgreement: (own: boolean) => void
}) {
  const answer = check.state === 'done' ? check.statuses[name] : undefined
  const warning = agreementWarning(ownAgreement, answer)
  const hint =
    ownAgreement === true
      ? `Parcels are booked on this shop's own ${name} agreement.`
      : ownAgreement === false
        ? "Parcels are booked on Shipmondo's agreement."
        : 'Not chosen yet. Until it is, the app follows what Shipmondo reports for each parcel.'
  return (
    <View className="rounded-sm border border-line bg-white">
      <View className="flex-row items-center gap-3 px-4 py-3">
        <CarrierLogo name={name} size={40} />
        <View className="flex-1">
          <Toggle label={name} hint={shown ? 'Customers can choose it' : 'Hidden from customers'} value={shown} onChange={onShown} accessibilityLabel={`${name}, shown to customers`} />
        </View>
      </View>
      <View className="gap-2 border-t border-line px-4 py-3">
        <Toggle label="Own agreement" hint={hint} value={ownAgreement === true} onChange={onOwnAgreement} accessibilityLabel={`Own agreement for ${name}`} />
        {answer && answer.own !== null ? (
          <View className="flex-row items-center gap-1.5">
            {answer.own ? <CircleCheck size={16} color="#22A05B" /> : null}
            <Text className={`flex-1 text-sm ${answer.own ? 'text-success' : 'text-muted'}`}>
              {answer.own ? `Shipmondo: this account has its own ${name} agreement.` : `Shipmondo: this account has no own ${name} agreement.`}
            </Text>
          </View>
        ) : null}
        {warning ? (
          <View className="flex-row items-start gap-2 rounded-sm bg-error-bg p-3" accessibilityRole="alert">
            <TriangleAlert size={18} color="#a33b2e" />
            <Text className="flex-1 text-sm font-medium text-error">
              {warning === 'no_own_agreement'
                ? `Turn this off. Shipmondo has no own ${name} agreement on this account, so ${name} parcels cannot be booked while it is on.`
                : `${name} cannot be booked on Shipmondo's agreement from this account. Turn "Own agreement" on, or hide ${name} from customers.`}
            </Text>
          </View>
        ) : null}
        <Text className="text-sm text-muted">Prices: {pricesLine(name, ownPrices, ownAbroadPrices)}</Text>
      </View>
    </View>
  )
}
