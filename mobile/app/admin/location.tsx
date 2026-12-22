import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen'
import { ChevronLeft, ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react-native'
import { Button } from '@/components/Button'
import { Toggle } from '@/components/Toggle'
import { CarrierLogo } from '@/components/CarrierLogo'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LocationPrices } from '@/components/LocationPrices'
import { useLocations } from '@/lib/location-context'
import { ApiError } from '@/lib/api'
import { fetchAgreements } from '@/lib/agreements'
import { CONTENT_MAX_WIDTH, PADDED_MAX_WIDTH } from '@/lib/layout'
import { TextField } from '@/components/TextField'
import { SERVICE_POINT_LABEL } from '@/lib/carriers'
import {
  BASE_PRICE_CARRIER,
  CARRIER_NAMES,
  DELIVERY_CHOICES,
  HIGHEST_CARRIER_PERCENT,
  agreementWarning,
  carrierHasDelivery,
  carrierOffered,
  carrierPercentOf,
  deliveryOn,
  priceChangeCount,
  sameSettings,
  withAgreementsFromShipmondo,
  withCarrierPercent,
  withDelivery,
  withOwnAgreement,
  type AgreementStatuses,
  type CarrierName,
  type LocationConfig,
} from '@/lib/locationRules'
import type { DeliveryLocation } from '@/lib/types'

// Admin → Settings → Location. The list picks the location this tablet stands in. The editor sets,
// for that location: which carriers the customers see, whether each carrier is booked on the
// shop's own agreement or on Shipmondo's, which delivery choices each carrier is sold with, what
// each carrier costs compared with PostNord, and the prices. Nothing counts until Save is pressed,
// except the agreement switches that are filled in from Shipmondo the first time (see askShipmondo).
//
// Delivery choices and percent (from version 1.15.0, owner's rules of 22 Dec 2026): under each
// carrier are switches for pickup point, home and business. They start as every location was
// before: on for each choice the carrier has (Bring and DAO have no business delivery). The price
// list is PostNord's price; DAO, Bring and GLS cost it plus a percent, 10 to start with.
//
// Prices (from version 1.14.0, owner's rules of 22 Dec 2026): every shop starts with the same price
// list, which lives on the server, and can change any price of it here (LocationPrices). Only the
// changed prices are kept with the location. The price lists a location typed in versions before
// 1.14.0 stay saved on the tablet, untouched, but are no longer shown or used.

type Check = { state: 'asking' | 'done' | 'failed' | 'not_set_up'; statuses: AgreementStatuses }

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
            const carriersOn = CARRIER_NAMES.filter((name) => carrierOffered(location, name)).length
            const ownAgreements = CARRIER_NAMES.filter((name) => location.ownAgreement?.[name])
            const ownPrices = priceChangeCount(location)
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
                    {ownPrices ? ` · ${ownPrices} own ${ownPrices === 1 ? 'price' : 'prices'}` : ''}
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
  const [check, setCheck] = useState<Check>({ state: 'asking', statuses: {} })
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [askLeave, setAskLeave] = useState(false)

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
    if (!dirty || saving) return
    setSaving(true)
    try {
      await saveLocation(draft)
    } finally {
      if (onScreen.current) setSaving(false)
    }
  }

  const status = dirty ? { tone: 'muted' as const, text: 'You have changes that are not saved yet.' } : { tone: 'success' as const, text: 'Everything is saved on this tablet.' }

  const footer = (
    <View className="border-t border-line bg-white">
      <View className={`w-full ${PADDED_MAX_WIDTH} gap-2 self-center px-5 pb-4 pt-3`}>
        <Text accessibilityRole="text" className={`text-sm font-medium ${status.tone === 'success' ? 'text-success' : 'text-muted'}`}>
          {status.text}
        </Text>
        <Button label={dirty ? 'Save changes' : 'Saved'} size="lg" loading={saving} disabled={!dirty} onPress={save} />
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
            <Text className="text-sm text-muted">
              Under each carrier you choose what customers can ship with: pickup point, home and business. PostNord&apos;s price is the price list below. The other carriers cost that price plus their percent.
            </Text>
          </View>
          <CheckLine check={check} onRetry={askAgain} />
          {CARRIER_NAMES.map((name) => (
            <CarrierCard
              key={name}
              name={name}
              shown={draft.carriers[name]}
              ownAgreement={draft.ownAgreement?.[name]}
              check={check}
              deliveries={DELIVERY_CHOICES.filter((choice) => deliveryOn(draft, name, choice))}
              percent={carrierPercentOf(draft, name)}
              onShown={(shown) => setDraft((current) => ({ ...current, carriers: { ...current.carriers, [name]: shown } }))}
              onOwnAgreement={(own) => setDraft((current) => withOwnAgreement(current, name, own))}
              onDelivery={(choice, on) => setDraft((current) => withDelivery(current, name, choice, on))}
              onPercent={(percent) => setDraft((current) => withCarrierPercent(current, name, percent))}
            />
          ))}
        </View>

        <LocationPrices location={draft} onChange={setDraft} />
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

// What the three delivery choices are called on this screen.
const DELIVERY_NAME: Record<DeliveryLocation, string> = { service_point: 'Pickup point', home: 'Home delivery', business: 'Business' }

function CarrierCard({
  name,
  shown,
  ownAgreement,
  check,
  deliveries,
  percent,
  onShown,
  onOwnAgreement,
  onDelivery,
  onPercent,
}: {
  name: CarrierName
  shown: boolean
  ownAgreement: boolean | undefined
  check: Check
  // The delivery choices that are on for this carrier at this location.
  deliveries: DeliveryLocation[]
  // What the carrier costs more than PostNord, in percent.
  percent: number
  onShown: (shown: boolean) => void
  onOwnAgreement: (own: boolean) => void
  onDelivery: (choice: DeliveryLocation, on: boolean) => void
  onPercent: (percent: number) => void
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
          <Toggle
            label={name}
            hint={!shown ? 'Hidden from customers' : deliveries.length ? 'Customers can choose it' : 'Not shown to customers: no delivery choice is on'}
            value={shown}
            onChange={onShown}
            accessibilityLabel={`${name}, shown to customers`}
          />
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
      </View>

      {/* What customers can ship with at this location. A choice the carrier does not have stays off. */}
      <View className="gap-1 border-t border-line px-4 py-3">
        <Text className="text-sm font-bold text-ink">Customers can ship with</Text>
        {DELIVERY_CHOICES.map((choice) => {
          const has = carrierHasDelivery(name, choice)
          // The carrier's own name for its pickup point, when it has one ("Pickup point (daoSHOP)").
          const ownName = SERVICE_POINT_LABEL[name]
          const label = choice === 'service_point' && ownName && !/pickup point/i.test(ownName) ? `${DELIVERY_NAME[choice]} (${ownName})` : DELIVERY_NAME[choice]
          return (
            <Toggle
              key={choice}
              label={label}
              hint={has ? undefined : `${name} has no ${DELIVERY_NAME[choice].toLowerCase()} delivery in this app.`}
              value={deliveries.includes(choice)}
              disabled={!has}
              onChange={(on) => onDelivery(choice, on)}
              accessibilityLabel={`${name}, ${DELIVERY_NAME[choice]}`}
            />
          )
        })}
        {shown && deliveries.length === 0 ? (
          <View className="flex-row items-start gap-2 rounded-sm bg-error-bg p-3" accessibilityRole="alert">
            <TriangleAlert size={18} color="#a33b2e" />
            <Text className="flex-1 text-sm font-medium text-error">
              No delivery choice is on, so customers cannot choose {name}. Turn one on, or turn {name} off.
            </Text>
          </View>
        ) : null}
      </View>

      {/* The price list is PostNord's price. Every other carrier costs it plus a percent. */}
      <View className="gap-1.5 border-t border-line px-4 py-3">
        <Text className="text-sm font-bold text-ink">Price</Text>
        {name === BASE_PRICE_CARRIER ? (
          <Text className="text-sm text-muted">PostNord&apos;s price is the price list (see Prices below). The other carriers cost that price plus their percent.</Text>
        ) : (
          <>
            <View className="sm:w-1/2">
              <TextField
                label={`${name}: percent on top of the PostNord price`}
                accessibilityLabel={`${name}, percent on top of the PostNord price`}
                keyboardType="number-pad"
                maxLength={3}
                value={String(percent)}
                onChangeText={(text: string) => onPercent(Math.min(HIGHEST_CARRIER_PERCENT, Number(text.replace(/[^0-9]/g, '')) || 0))}
              />
            </View>
            <Text className="text-sm text-muted">
              {percent > 0
                ? `${name} costs ${percent} % more than PostNord. Where PostNord costs 100 DKK, ${name} costs ${Math.round(100 + percent)} DKK.`
                : `0 means ${name} costs the same as PostNord.`}
            </Text>
          </>
        )}
      </View>
    </View>
  )
}
