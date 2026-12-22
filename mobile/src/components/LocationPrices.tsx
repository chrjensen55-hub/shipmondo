import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { ChevronDown } from 'lucide-react-native'
import { Button } from './Button'
import { TextField } from './TextField'
import { ListSheet } from './ListSheet'
import { ConfirmDialog } from './ConfirmDialog'
import { api } from '@/lib/api'
import { countrySearchText, englishCountryName } from '@/lib/countryNames'
import { priceCell, priceChangeCount, withPriceChange, withoutPriceChanges, type LocationConfig, type PriceListColumn } from '@/lib/locationRules'
import type { PriceListSection } from '@/lib/types'

// The prices of a location, on Admin → Settings → Location (from version 1.14.0).
//
// Every shop starts with the same price list, which lives on the server (/api/price-list). This
// card shows it, section by section, and lets the shop type a price of its own into any field. Only
// the prices the shop has changed are kept on the tablet (`priceChanges` of the location); a field
// that is left empty follows the standard price list, also when head office changes it later.
// Nothing counts until Save is pressed on the location screen.
//
// The price list has two columns: a pickup point, which is only sold inside Denmark, and an
// address, which is the same price for home delivery and for business. The prices are PostNord's:
// from version 1.15.0 the other carriers cost them plus the percent set under each carrier on the
// location screen.

type Area = 'denmark' | 'abroad'
type Load = 'asking' | 'done' | 'failed'

// The answer is kept while the app runs, so the card opens at once the next time. It is still
// asked for again each time, in case the price list was changed.
let lastSections: PriceListSection[] | null = null

const kg = (value: number) => String(value)
const range = (weights: number[], index: number) => `${index === 0 ? 0 : kg(weights[index - 1])} – ${kg(weights[index])} kg`

// A section is named by its countries. The two large groups get a short name.
function sectionName(section: PriceListSection): string {
  if (section.countries.length === 0) return 'Rest of the world'
  const names = section.countries.map(englishCountryName)
  return names.length > 8 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more countries` : names.join(', ')
}

export function LocationPrices({ location, onChange }: { location: LocationConfig; onChange: (next: LocationConfig) => void }) {
  const [sections, setSections] = useState<PriceListSection[] | null>(lastSections)
  const [load, setLoad] = useState<Load>(lastSections ? 'done' : 'asking')
  const [attempt, setAttempt] = useState(0)
  const [area, setArea] = useState<Area>('denmark')
  const [abroadId, setAbroadId] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [askReset, setAskReset] = useState(false)

  useEffect(() => {
    let wanted = true
    api<{ sections?: PriceListSection[] }>('/api/price-list').then(
      (data) => {
        if (!wanted || !data.sections?.length) return
        lastSections = data.sections
        setSections(data.sections)
        setLoad('done')
      },
      () => {
        // With an earlier answer on screen the card stays usable.
        if (wanted) setLoad(lastSections ? 'done' : 'failed')
      },
    )
    return () => {
      wanted = false
    }
  }, [attempt])

  function tryAgain() {
    setLoad('asking')
    setAttempt((n) => n + 1)
  }

  const changed = priceChangeCount(location)
  const denmark = sections?.find((section) => section.countries.includes('DK'))
  const abroad = (sections ?? []).filter((section) => section !== denmark)
  const shown = area === 'denmark' ? denmark : (abroad.find((section) => section.id === abroadId) ?? abroad[0])

  const own = (column: PriceListColumn, maxWeight: number) => (shown ? location.priceChanges?.[priceCell(shown.id, column, maxWeight)] : undefined)
  const change = (column: PriceListColumn, maxWeight: number) => (price: number | undefined) => {
    if (shown) onChange(withPriceChange(location, priceCell(shown.id, column, maxWeight), price))
  }

  return (
    <View className="gap-3 rounded-md border border-line bg-white p-4">
      <View className="gap-1">
        <Text className="text-lg font-bold text-ink">Prices (DKK)</Text>
        <Text className="text-sm text-muted">
          Every shop starts with the same Pak &amp; Send price list. Type a price to give this location a price of its own. An empty field uses the standard price. These are PostNord&apos;s prices: the other carriers cost them plus their percent (set under each carrier above). Business costs the same as home delivery.
        </Text>
      </View>

      {load === 'asking' && !sections ? (
        <View className="flex-row items-center gap-2 rounded-sm bg-cream p-3">
          <ActivityIndicator size="small" color="#0B4F82" />
          <Text className="flex-1 text-sm text-body">Getting the price list…</Text>
        </View>
      ) : null}

      {load === 'failed' ? (
        <View className="gap-2 rounded-sm bg-cream p-3">
          <Text className="text-sm text-body">Could not get the price list. Check the internet connection. The prices this location has changed are still in use.</Text>
          <Pressable accessibilityRole="button" onPress={tryAgain} hitSlop={8} className="self-start py-1 active:opacity-60">
            <Text className="text-sm font-semibold text-ocean">Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {sections ? (
        <>
          <View className="flex-row items-center justify-between gap-3 rounded-sm bg-cream p-3">
            <Text className="flex-1 text-sm font-medium text-body">
              {changed === 0 ? 'This location uses the standard prices.' : changed === 1 ? 'This location has 1 price of its own.' : `This location has ${changed} prices of its own.`}
            </Text>
            {changed > 0 ? <Button label="Use the standard prices" variant="secondary" onPress={() => setAskReset(true)} /> : null}
          </View>

          <View className="flex-row gap-2.5" accessibilityRole="tablist">
            {(['denmark', 'abroad'] as Area[]).map((value) => {
              const selected = value === area
              const count = value === 'denmark' ? (denmark ? priceChangeCount(location, denmark.id) : 0) : changed - (denmark ? priceChangeCount(location, denmark.id) : 0)
              return (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={value === 'denmark' ? 'Prices in Denmark' : 'Prices abroad'}
                  onPress={() => setArea(value)}
                  className={`min-h-[60px] flex-1 justify-center gap-0.5 rounded-md border-2 px-3.5 py-2 ${selected ? 'border-ocean bg-mint' : 'border-line bg-white active:bg-cream'}`}
                >
                  <Text className={`text-base font-bold ${selected ? 'text-ocean' : 'text-ink'}`}>{value === 'denmark' ? 'Denmark' : 'Abroad'}</Text>
                  <Text className="text-xs text-muted">
                    {value === 'denmark' ? 'Pickup point, home and business' : 'Home and business. No pickup point'}
                    {count > 0 ? ` · ${count} own` : ''}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {area === 'abroad' && shown ? (
            <View className="gap-1.5">
              <Text className="text-[13px] font-medium text-ink">Country group</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Country group: ${sectionName(shown)}`}
                onPress={() => setChoosing(true)}
                className="min-h-[56px] flex-row items-center gap-3 rounded-[8px] border-[1.5px] border-ocean bg-white px-3.5 py-2 active:bg-cream"
              >
                <Text className="flex-1 text-base font-semibold text-ink">{sectionName(shown)}</Text>
                <Text className="text-[13px] font-medium text-ocean">Change</Text>
                <ChevronDown size={18} color="#0B4F82" />
              </Pressable>
              <Text className="text-sm text-muted">
                {shown.countries.length === 0 ? 'Every country that is in no other group, for example Australia, Brazil and India.' : shown.countries.length > 8 ? shown.countries.map(englishCountryName).join(', ') : 'One price for every country of the group.'}
              </Text>
            </View>
          ) : null}

          {shown && area === 'denmark'
            ? shown.weights.map((maxWeight, i) => (
                <View key={maxWeight} className="gap-2 rounded-sm border border-line bg-cream p-3.5">
                  <Text className="text-sm font-bold text-ink">{range(shown.weights, i)}</Text>
                  <View className="flex-row gap-3">
                    <View className="flex-1">
                      <PriceField label="Pickup point" where={`Pickup point, ${range(shown.weights, i)}`} standard={shown.prices.service_point?.[i] ?? null} own={own('service_point', maxWeight)} onChange={change('service_point', maxWeight)} />
                    </View>
                    <View className="flex-1">
                      <PriceField label="Home & Business" where={`Home and business, ${range(shown.weights, i)}`} standard={shown.prices.home?.[i] ?? null} own={own('home', maxWeight)} onChange={change('home', maxWeight)} />
                    </View>
                  </View>
                </View>
              ))
            : null}

          {shown && area === 'abroad' ? (
            <View className="gap-2 rounded-sm border border-line bg-cream p-3.5">
              <Text className="text-sm font-bold text-ink">Home &amp; Business</Text>
              {/* One field per weight class: two in a row on a phone, three on a tablet. */}
              <View className="flex-row flex-wrap gap-x-3 gap-y-2.5">
                {shown.weights.map((maxWeight, i) => (
                  <View key={maxWeight} className="flex-grow basis-[46%] sm:basis-[30%]">
                    <PriceField label={range(shown.weights, i)} where={`${sectionName(shown)}, ${range(shown.weights, i)}`} standard={shown.prices.home?.[i] ?? null} own={own('home', maxWeight)} onChange={change('home', maxWeight)} />
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      <ListSheet
        visible={choosing}
        title="Country group"
        items={abroad.map((section) => {
          const count = priceChangeCount(location, section.id)
          return { value: section.id, label: sectionName(section), trailing: count > 0 ? `${count} own` : undefined, searchText: `${section.heading} ${section.countries.map(countrySearchText).join(' ')}` }
        })}
        selectedValue={shown?.id}
        onSelect={setAbroadId}
        onClose={() => setChoosing(false)}
        searchable
      />

      <ConfirmDialog
        visible={askReset}
        title="Use the standard prices?"
        message={`The ${changed === 1 ? 'price' : `${changed} prices`} typed for ${location.name} ${changed === 1 ? 'is' : 'are'} removed, and it follows the standard price list again. Nothing changes until you press Save.`}
        cancelLabel="Cancel"
        confirmLabel="Use standard prices"
        onCancel={() => setAskReset(false)}
        onConfirm={() => {
          setAskReset(false)
          onChange(withoutPriceChanges(location))
        }}
      />
    </View>
  )
}

// One price of the price list. Empty, it shows the standard price in grey and that price is used.
// With a number typed in, that number is this location's own price. A weight the price list does
// not sell stays closed.
function PriceField({ label, where, standard, own, onChange }: { label: string; where: string; standard: number | null; own: number | undefined; onChange: (price: number | undefined) => void }) {
  if (standard === null) return <TextField label={label} accessibilityLabel={`${where}: not offered`} editable={false} value="" placeholder="Not offered" />
  return (
    <View className="gap-1">
      <TextField
        label={label}
        accessibilityLabel={`${where}. Standard price ${standard}`}
        keyboardType="number-pad"
        maxLength={6}
        value={own === undefined ? '' : String(own)}
        placeholder={`${standard} (standard)`}
        onChangeText={(text: string) => onChange(Number(text.replace(/[^0-9]/g, '')) || undefined)}
      />
      {own === undefined ? null : <Text className="text-xs font-medium text-ocean">Own price. Standard: {standard}</Text>}
    </View>
  )
}
