import { Component, type ReactNode } from 'react'
import { Pressable, Text, View, useWindowDimensions } from 'react-native'
import { Button } from './Button'
import { PriceMascot } from './PriceMascot'
import { useLang } from '@/lib/i18n'

// The page column is at most this wide (CONTENT_MAX_WIDTH in lib/layout.ts) and has 24 px of
// space on each side (px-6 in WizardScreen).
const COLUMN_WIDTH = 720
const PAGE_PADDING = 24

// The card under the carriers on the first page: the calculator character at the left, and a
// speech bubble with the question and the button at the right. It is as wide as the carriers and
// as high as one carrier box, and the whole card opens the price check, not only the button.
//
// Sizes follow the width of the card, so the character and the bubble keep their proportions from
// a phone to a large tablet. `roomy` is false where the page is short of height (a phone, or a
// tablet lying on its side): the card is then as low as the carrier boxes are there.
export function PriceCheckCard({ onOpen, opening, roomy }: { onOpen: () => void; opening: boolean; roomy: boolean }) {
  const tr = useLang()
  const { width: windowWidth } = useWindowDimensions()
  const cardWidth = Math.min(COLUMN_WIDTH, windowWidth - 2 * PAGE_PADDING)
  // 1 on an upright 10" tablet, down to 0.5 on a phone.
  const size = Math.min(roomy ? 1 : 0.7, Math.max(0.5, cardWidth / COLUMN_WIDTH))
  const large = cardWidth > 0.8 * COLUMN_WIDTH

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tr.priceCardTitle}. ${tr.priceCardButton}`}
      accessibilityState={{ busy: opening }}
      onPress={onOpen}
      className={`min-h-[160px] flex-row items-end overflow-hidden rounded-lg bg-mint active:opacity-90 ${roomy ? 'sm:min-h-[230px]' : ''}`}
    >
      {/* The floor the character stands and walks on. */}
      <View className="absolute bottom-0 left-0 right-0 h-[20%] bg-[#D5E3F1]" />

      <View style={{ paddingLeft: Math.round(28 * size), paddingBottom: Math.round(12 * size), paddingTop: Math.round(18 * size) }}>
        <OnlyIfItDraws width={Math.round((208 + 44) * size)}>
          <PriceMascot width={Math.round(208 * size)} walk={Math.round(44 * size)} />
        </OnlyIfItDraws>
      </View>

      <View className="flex-1 self-center py-3 pl-4 pr-4 sm:pl-6 sm:pr-6">
        <View className="rounded-xl bg-white p-4 shadow-sm sm:p-5">
          {/* The tip of the speech bubble, pointing at the character. */}
          <View className="absolute -left-2 h-5 w-5 rounded-[3px] bg-white" style={{ top: '50%', marginTop: -10, transform: [{ rotate: '45deg' }] }} />
          <View className="gap-3">
            <Text className={`font-bold text-ink ${large ? 'text-2xl' : 'text-base'}`}>{tr.priceCardTitle}</Text>
            <View className="self-start">
              <Button label={tr.priceCardButton} size={large ? 'lg' : 'md'} onPress={onOpen} loading={opening} />
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  )
}

// The character is decoration. If it ever fails to draw on some tablet, the first page must still
// work: the card then shows without it, and the error goes to the log, never onto the screen.
class OnlyIfItDraws extends Component<{ width: number; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    console.error('The price check character could not be drawn', error)
  }

  render() {
    return this.state.failed ? <View style={{ width: this.props.width }} /> : this.props.children
  }
}
