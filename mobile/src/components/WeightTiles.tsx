import { Pressable, Text, View } from 'react-native'
import { CheckCircle2, Package } from 'lucide-react-native'
import { boxSizeFor } from '@/lib/carrierRates'
import { formatWeightRange } from '@/lib/format'
import { useLang, useLangCode } from '@/lib/i18n'

// Box icon size steps up in fixed increments across the weight classes so the largest boxes read as
// bigger without a 35 kg box becoming 35x the size of a 1 kg one.
function iconSizeFor(index: number, total: number) {
  const min = 22
  const max = 40
  if (total <= 1) return max
  return Math.round(min + ((max - min) * index) / (total - 1))
}

/**
 * The weight classes as tiles: a parcel, "0,5 - 1 kg" and the largest box of that class. The same
 * tiles on the parcel step and in the price check, so the customer chooses weight and size the same
 * way in both places.
 *
 * Three tiles in a row, each exactly a third of the row: the space between the tiles is padding
 * inside each third, so the row always ends at the edge (three tiles of 31 % did not). A tile
 * grows to the height of its row, so the tiles of a row are equally high when one of them needs
 * another line of text.
 */
export function WeightTiles({ classes, selected, onChoose }: { classes: number[]; selected: number | null; onChoose: (max: number) => void }) {
  const tr = useLang()
  const lang = useLangCode()
  return (
    <View className="-m-[5px] flex-row flex-wrap" accessibilityRole="radiogroup">
      {classes.map((max, i) => {
        const lower = i === 0 ? 0 : classes[i - 1]
        const chosen = selected === max
        const box = boxSizeFor(max)
        const range = formatWeightRange(lower, max, lang)
        return (
          <View key={max} className="w-1/3 p-[5px]">
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={`${range}, ${tr.maxSizeLabel} ${box.length}×${box.width}×${box.height} cm`}
              onPress={() => onChoose(max)}
              className={`min-h-[104px] flex-grow items-center justify-center gap-1 rounded-md border-2 px-1 py-2.5 active:bg-line sm:min-h-[124px] ${chosen ? 'border-ocean bg-mint' : 'border-line bg-white'}`}
            >
              {chosen && (
                <View className="absolute right-1.5 top-1.5">
                  <CheckCircle2 size={18} color="#0B4F82" fill="#ffffff" />
                </View>
              )}
              <Package size={iconSizeFor(i, classes.length)} color={chosen ? '#0B4F82' : '#6B7280'} strokeWidth={1.75} />
              {/* Plain "0,5 - 1 kg" at a single unit, so the range reads at a glance without converting grams. */}
              <Text className={`text-center text-sm font-bold sm:text-lg ${chosen ? 'text-ocean' : 'text-ink'}`}>{range}</Text>
              <Text className="text-center text-xs text-muted sm:text-sm">
                {tr.maxSizeLabel} {box.length}×{box.width}×{box.height} cm
              </Text>
            </Pressable>
          </View>
        )
      })}
    </View>
  )
}
