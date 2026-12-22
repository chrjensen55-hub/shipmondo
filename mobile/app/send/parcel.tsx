import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Plus, Ruler, Trash2 } from 'lucide-react-native'
import { TextField } from '@/components/TextField'
import { WeightTiles } from '@/components/WeightTiles'
import { WizardScreen } from '@/components/WizardScreen'
import { useWizard, firstParcelSize } from '@/lib/wizard-context'
import { boxSizeFor, weightClasses } from '@/lib/carrierRates'
import { useLang } from '@/lib/i18n'
import type { Parcel } from '@/lib/types'

/* eslint-disable @typescript-eslint/no-require-imports */
const boxWeightImage = require('../../assets/images/box-weight.png')
const boxSizeImage = require('../../assets/images/box-size.png')
/* eslint-enable @typescript-eslint/no-require-imports */

export default function ParcelStep() {
  const router = useRouter()
  const { draft, setDraft } = useWizard()
  const tr = useLang()
  const [weightChosen, setWeightChosen] = useState<Set<string>>(new Set())
  // The country is chosen two steps later, so every weight class of the price list is shown for
  // the chosen delivery. The price follows the country and is first shown on the review step.
  const brackets = weightClasses(undefined, draft.deliveryLocation)

  function chooseWeight(id: string, maxWeight: number) {
    setWeightChosen((prev) => new Set(prev).add(id))
    const box = boxSizeFor(maxWeight)
    setDraft((d) => ({ ...d, parcels: d.parcels.map((p) => (p.id === id ? { ...p, weight: maxWeight, ...box } : p)) }))
  }

  function updateDimension(id: string, key: 'length' | 'width' | 'height', value: string) {
    const n = Number(value.replace(/[^0-9]/g, '')) || 0
    setDraft((d) => ({ ...d, parcels: d.parcels.map((p) => (p.id === id ? { ...p, [key]: n } : p)) }))
  }

  function addParcel() {
    const id = `parcel-${Date.now()}`
    setDraft((d) => ({ ...d, parcels: [...d.parcels, { id, ...firstParcelSize(d.deliveryLocation) }] }))
  }

  function removeParcel(id: string) {
    setDraft((d) => ({ ...d, parcels: d.parcels.filter((p) => p.id !== id) }))
    setWeightChosen((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  const canContinue = draft.parcels.every((p) => weightChosen.has(p.id) && p.weight > 0 && p.length > 0 && p.width > 0 && p.height > 0)

  return (
    <WizardScreen
      title={tr.weightHeading}
      subtitle={tr.weightHint}
      step={3}
      icons={[boxWeightImage, boxSizeImage]}
      onContinue={() => router.push('/send/sender')}
      continueDisabled={!canContinue}
      continueHint={tr.weightMissingHint}
    >
      {draft.parcels.map((parcel, index) => (
        <ParcelCard
          key={parcel.id}
          parcel={parcel}
          index={index}
          brackets={brackets}
          selectedWeight={weightChosen.has(parcel.id) ? parcel.weight : null}
          canRemove={draft.parcels.length > 1}
          onChooseWeight={(max) => chooseWeight(parcel.id, max)}
          onUpdateDimension={(key, value) => updateDimension(parcel.id, key, value)}
          onRemove={() => removeParcel(parcel.id)}
        />
      ))}
      <Pressable
        accessibilityRole="button"
        onPress={addParcel}
        className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-md border border-dashed border-ocean bg-white active:bg-cream"
      >
        <Plus size={18} color="#0B4F82" />
        <Text className="text-base font-medium text-ocean">{tr.addParcel}</Text>
      </Pressable>
    </WizardScreen>
  )
}

function ParcelCard({
  parcel,
  index,
  brackets,
  selectedWeight,
  canRemove,
  onChooseWeight,
  onUpdateDimension,
  onRemove,
}: {
  parcel: Parcel
  index: number
  brackets: number[]
  selectedWeight: number | null
  canRemove: boolean
  onChooseWeight: (max: number) => void
  onUpdateDimension: (key: 'length' | 'width' | 'height', value: string) => void
  onRemove: () => void
}) {
  const tr = useLang()
  return (
    <View className="gap-3.5 rounded-md border border-line bg-white p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-bold text-ink">
          {tr.parcelLabel} {index + 1}
        </Text>
        {canRemove && (
          <Pressable accessibilityRole="button" onPress={onRemove} className="flex-row items-center gap-1 py-1">
            <Trash2 size={16} color="#a33b2e" />
            <Text className="text-sm font-semibold text-error">{tr.remove}</Text>
          </Pressable>
        )}
      </View>
      <WeightTiles classes={brackets} selected={selectedWeight} onChoose={onChooseWeight} />
      {selectedWeight !== null && (
        <View className="gap-2.5">
          <View className="flex-row items-center gap-1.5">
            <Ruler size={15} color="#6B7280" />
            <Text className="text-sm font-bold text-ink">{tr.exactSizeLabel}</Text>
          </View>
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <TextField label={tr.lengthLabel} keyboardType="number-pad" value={String(parcel.length)} onChangeText={(v) => onUpdateDimension('length', v)} />
            </View>
            <View className="flex-1">
              <TextField label={tr.widthLabel} keyboardType="number-pad" value={String(parcel.width)} onChangeText={(v) => onUpdateDimension('width', v)} />
            </View>
            <View className="flex-1">
              <TextField label={tr.heightLabel} keyboardType="number-pad" value={String(parcel.height)} onChangeText={(v) => onUpdateDimension('height', v)} />
            </View>
          </View>
        </View>
      )}
    </View>
  )
}
