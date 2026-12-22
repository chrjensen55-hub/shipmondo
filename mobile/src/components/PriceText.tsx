import { PixelRatio, Text, useWindowDimensions } from 'react-native'
import { TABLET_MIN_WIDTH } from '@/lib/layout'

// The text sizes a price is written in: the Tailwind classes, and the same size in numbers for a
// phone and for a tablet (text-base 16, text-xl 20, text-2xl 24).
const SIZES = {
  // A price in a list (the price check).
  row: { className: 'text-base sm:text-xl', phone: 16, tablet: 20 },
  // The price the customer pays (the review step).
  total: { className: 'text-2xl', phone: 24, tablet: 24 },
  // A price in a line of an admin list.
  line: { className: 'text-base', phone: 16, tablet: 16 },
}

// Every character gets this much of the text size in width. Bold digits and capitals are about
// 0.55 to 0.7 of the text size wide, so the text always has room to spare.
const ROOM_PER_CHARACTER = 0.8

/**
 * A price with its currency, for example "83 DKK", that is always written out in full.
 *
 * Why this is a component of its own: until version 1.14.0 a price was an ordinary text, exactly as
 * wide as its words. On some Android tablets (seen on a shop tablet on 22 Dec 2026) bold text is
 * drawn a little wider than it was measured. "83 DKK" then no longer fits on its line, "DKK" moves
 * to a second line, and that line is outside the box: the customer saw "83" and an empty space.
 *
 * So a price never depends on an exact fit:
 * - its box is wider than the text (room for every character and some to spare), right-aligned,
 * - number and currency are joined by a space that cannot break,
 * - and it is one line: if it ever did not fit, the end would show "…" instead of vanishing.
 *
 * Write every price that has its currency after it with this component.
 */
export function PriceText({ amount, size = 'row', className = '' }: { amount: string; size?: keyof typeof SIZES; className?: string }) {
  const tablet = useWindowDimensions().width >= TABLET_MIN_WIDTH
  const look = SIZES[size]
  const text = `${amount}\u00A0DKK`
  const textSize = (tablet ? look.tablet : look.phone) * PixelRatio.getFontScale()
  return (
    <Text numberOfLines={1} style={{ minWidth: Math.ceil(text.length * textSize * ROOM_PER_CHARACTER) }} className={`text-right font-bold text-ocean ${look.className} ${className}`}>
      {text}
    </Text>
  )
}
