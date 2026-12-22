import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, View } from 'react-native'
import { useIsFocused } from 'expo-router'

// One beat: the button grows a little and comes back while a soft ring spreads out from it and
// fades, then a short rest. Long enough to be calm, short enough to be noticed.
const BEAT_MS = 1700

// The ring has the button's shape and colour (the accent button: orange, corners of 10) and lies
// under it. Plain styles, as for the character: animated views take no Tailwind classes here.
const RING = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 10, backgroundColor: '#F59E0B' } as const

/**
 * Draws the eye to the one button the customer must tap next (Calculate price in the price check).
 * `active` turns the movement on, for example once a weight is chosen.
 *
 * Like the calculator character on the first page it is one native animation: a single looping
 * value that every moving part reads through an interpolation. Nothing runs in JavaScript while it
 * moves, so it can never slow down a tap (rule 9 in CLAUDE.md), and it only runs while its page is
 * on screen.
 */
export function Pulse({ active, children }: { active: boolean; children: ReactNode }) {
  const [beat] = useState(() => new Animated.Value(0))
  const onScreen = useIsFocused()
  const moving = active && onScreen

  useEffect(() => {
    if (!moving) return
    const loop = Animated.loop(Animated.timing(beat, { toValue: 1, duration: BEAT_MS, easing: Easing.linear, useNativeDriver: true }))
    loop.start()
    return () => {
      loop.stop()
      beat.setValue(0)
    }
  }, [moving, beat])

  // The button itself: up to 3 % larger and back, twice in a row like a heartbeat, then still.
  const grow = beat.interpolate({ inputRange: [0, 0.12, 0.24, 0.36, 0.48, 1], outputRange: [1, 1.03, 1, 1.03, 1, 1] })
  // The ring behind it: starts at the button's edge, spreads out and fades.
  const ringWide = beat.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.05, 1.05] })
  const ringHigh = beat.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.45, 1.45] })
  const ringShows = beat.interpolate({ inputRange: [0, 0.05, 0.6, 1], outputRange: [0, 0.45, 0, 0] })

  return (
    <View>
      {moving ? (
        <Animated.View style={[RING, { opacity: ringShows, transform: [{ scaleX: ringWide }, { scaleY: ringHigh }] }]} />
      ) : null}
      <Animated.View style={{ transform: [{ scale: grow }] }}>{children}</Animated.View>
    </View>
  )
}
