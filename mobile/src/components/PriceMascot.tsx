import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Animated, Easing, View } from 'react-native'
import { useIsFocused } from 'expo-router'
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg'

// The calculator character on the first page. Every 10 seconds it waves once and walks a few
// steps to the right and back; in between it breathes and blinks.
//
// One clock drives everything: a single value runs from 0 to 10 (seconds) again and again on the
// native side, and each moving part reads its position from that value. Nothing runs in
// JavaScript while it moves, so taps on the page are answered as fast as without it, and it only
// runs while the first page is the page on screen.
//
// The drawing is 360 × 336 units (the viewBox below). Each moving part is a layer of the full
// drawing size, so a part turns around a point of the drawing with the same three steps
// everywhere: move the point to the layer's middle, turn, move back (see `around`).

const VIEW = { x: 0, y: 44, width: 360, height: 336 }
const VIEW_BOX = `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`
export const MASCOT_ASPECT = VIEW.height / VIEW.width

const INK = '#12343B'
const BODY = '#35BDB8'
const SIDE = '#1F8F8C'
const SCREEN = '#E3F6F3'
const KEY = '#1F6F78'
const OPERATOR = '#FFB23E'

// The 10 seconds, in seconds.
const CYCLE = 10
const BREATH = 2.5
const WAVE = { from: 2.5, to: 5.1 }
const STEP = 0.84
const WALK_RIGHT = { from: 5.5, to: 5.5 + 2 * STEP }
const WALK_LEFT = { from: 7.7, to: 7.7 + 2 * STEP }
const BLINKS = [1.1, 5.2, 9.55]

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
// 0 → 1, slow at both ends.
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x))
// 0 → 1 → 0 once per period.
const swell = (t: number, period: number) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / period)
const within = (t: number, span: { from: number; to: number }) => t >= span.from && t < span.to

// The walk at time t: the direction (1 right, -1 left), how far into the current step cycle it is
// (0 to 1), and a 0 → 1 → 0 envelope that lets the walk start and stop softly.
function walkAt(t: number): { dir: number; phase: number; envelope: number; since: number } | null {
  const span = within(t, WALK_RIGHT) ? WALK_RIGHT : within(t, WALK_LEFT) ? WALK_LEFT : null
  if (!span) return null
  const since = t - span.from
  return { dir: span === WALK_RIGHT ? 1 : -1, phase: (since / STEP) % 1, envelope: Math.min(ease(since / 0.18), ease((span.to - t) / 0.18)), since }
}

// How high a foot is lifted (0 to 1) at a point of the step cycle: up and down in the first half.
const lift = (phase: number) => (phase < 0.5 ? Math.sin(Math.PI * (phase / 0.5)) ** 2 : 0)

// A value that moves through `points` ([moment 0 to 1, value]) slowly at each point.
function through(points: [number, number][], p: number): number {
  for (let i = 1; i < points.length; i++) {
    const [p0, v0] = points[i - 1]
    const [p1, v1] = points[i]
    if (p <= p1) return v0 + (v1 - v0) * ease((p - p0) / (p1 - p0))
  }
  return points[points.length - 1][1]
}

// What each part does at time t, in units of the drawing and in degrees.
const MOVES = {
  // Breathing while standing, a quicker bounce while walking.
  bobY: (t: number) => {
    const walk = walkAt(t)
    if (walk) return -7 * swell(walk.since, STEP / 2)
    return t < 2 * BREATH ? -5 * swell(t, BREATH) : 0
  },
  shadow: (t: number) => {
    const walk = walkAt(t)
    if (walk) return 1 - 0.07 * swell(walk.since, STEP / 2)
    return t < 2 * BREATH ? 1 - 0.07 * swell(t, BREATH) : 1
  },
  // The body leans a little from side to side while walking.
  sway: (t: number) => {
    const walk = walkAt(t)
    return walk ? walk.envelope * (walk.dir * 2 - 3.5 * Math.cos(2 * Math.PI * walk.phase)) : 0
  },
  // The whole character: 0 at its place, 1 a few steps to the right.
  place: (t: number) => {
    if (within(t, WALK_RIGHT)) return ease((t - WALK_RIGHT.from) / (WALK_RIGHT.to - WALK_RIGHT.from))
    if (t >= WALK_RIGHT.to && t < WALK_LEFT.from) return 1
    if (within(t, WALK_LEFT)) return 1 - ease((t - WALK_LEFT.from) / (WALK_LEFT.to - WALK_LEFT.from))
    return 0
  },
  // Each foot in turn: how high it is lifted (0 to 1), and the same with the sign of the walking
  // direction, for the small swing forward that goes with the lift.
  leftLift: (t: number) => {
    const walk = walkAt(t)
    return walk ? lift(walk.phase) : 0
  },
  leftSwing: (t: number) => {
    const walk = walkAt(t)
    return walk ? walk.dir * lift(walk.phase) : 0
  },
  rightLift: (t: number) => {
    const walk = walkAt(t)
    return walk ? lift((walk.phase + 0.5) % 1) : 0
  },
  rightSwing: (t: number) => {
    const walk = walkAt(t)
    return walk ? walk.dir * lift((walk.phase + 0.5) % 1) : 0
  },
  // The right arm: up for the wave, a slow sway while standing, a swing while walking.
  arm: (t: number) => {
    if (within(t, WAVE)) {
      const p = (t - WAVE.from) / (WAVE.to - WAVE.from)
      return -58 * (p < 0.14 ? ease(p / 0.14) : p < 0.86 ? 1 : 1 - ease((p - 0.86) / 0.14))
    }
    const walk = walkAt(t)
    if (walk) return walk.envelope * (2 - 11 * Math.cos(2 * Math.PI * walk.phase))
    return t < BREATH ? 5 * swell(t, BREATH) : 0
  },
  // The forearm goes up and waves three times.
  forearm: (t: number) => {
    if (!within(t, WAVE)) return 0
    const p = (t - WAVE.from) / (WAVE.to - WAVE.from)
    return through([[0, 0], [0.14, -105], [0.26, -126], [0.38, -84], [0.5, -126], [0.62, -84], [0.74, -126], [0.86, -105], [1, 0]], p)
  },
  // The two small lines beside the waving hand.
  swish: (t: number) => {
    if (!within(t, WAVE)) return 0
    const p = (t - WAVE.from) / (WAVE.to - WAVE.from)
    return 0.8 * Math.min(clamp01((p - 0.18) / 0.12), clamp01((0.82 - p) / 0.12))
  },
  // A bigger smile during the wave.
  mouth: (t: number) => 1 + 0.2 * Math.min(ease((t - WAVE.from) / 0.2), ease((WAVE.to - t) / 0.2)),
  blink: (t: number) => {
    for (const at of BLINKS) if (t >= at && t < at + 0.36) return 1 - 0.92 * swell(t - at, 0.36)
    return 1
  },
  // The eyes look the way the character walks.
  pupils: (t: number) => {
    const walk = walkAt(t)
    return walk ? walk.dir * 3.5 * Math.min(ease(walk.since / 0.25), ease((STEP * 2 - walk.since) / 0.25)) : 0
  },
}

type Track = { inputRange: number[]; outputRange: number[] }

// The move as a list of moments and values, close enough together to look smooth. Moments on a
// straight line between their neighbours are left out, so a part that stands still costs nothing.
function track(move: (t: number) => number): Track {
  const moments: number[] = []
  const values: number[] = []
  const steps = Math.round(CYCLE / 0.04)
  for (let i = 0; i <= steps; i++) {
    moments.push((i * CYCLE) / steps)
    values.push(Math.round(move(Math.min((i * CYCLE) / steps, CYCLE - 0.0001)) * 1000) / 1000)
  }
  const inputRange = [moments[0]]
  const outputRange = [values[0]]
  for (let i = 1; i < moments.length - 1; i++) {
    const last = inputRange.length - 1
    const expected = outputRange[last] + ((values[i + 1] - outputRange[last]) * (moments[i] - inputRange[last])) / (moments[i + 1] - inputRange[last])
    if (Math.abs(expected - values[i]) > 0.0015) {
      inputRange.push(moments[i])
      outputRange.push(values[i])
    }
  }
  inputRange.push(moments[moments.length - 1])
  outputRange.push(values[values.length - 1])
  return { inputRange, outputRange }
}

// Worked out once, when the app starts.
const TRACKS = Object.fromEntries(Object.entries(MOVES).map(([name, move]) => [name, track(move)])) as Record<keyof typeof MOVES, Track>

// To thousandths, so every number is written plainly (never as 1e-7).
const tidy = (value: number) => Math.round(value * 1000) / 1000 || 0
const times = (source: Track, factor: number) => ({ inputRange: source.inputRange, outputRange: source.outputRange.map((value) => tidy(value * factor)) })
const degrees = (source: Track, factor = 1) => ({ inputRange: source.inputRange, outputRange: source.outputRange.map((value) => `${tidy(value * factor)}deg`) })

/**
 * `width` is the width of the character in the layout. `walk` is how far it walks to the right, so
 * the place it stands in must be `width + walk` wide.
 */
export function PriceMascot({ width, walk }: { width: number; walk: number }) {
  const height = Math.round(width * MASCOT_ASPECT)
  const scale = width / VIEW.width
  const [time] = useState(() => new Animated.Value(0))
  const onScreen = useIsFocused()

  useEffect(() => {
    if (!onScreen) return
    time.setValue(0)
    const loop = Animated.loop(Animated.timing(time, { toValue: CYCLE, duration: CYCLE * 1000, easing: Easing.linear, useNativeDriver: true }))
    loop.start()
    return () => loop.stop()
  }, [onScreen, time])

  const moves = useMemo(() => {
    const px = (name: keyof typeof TRACKS, factor: number) => time.interpolate(times(TRACKS[name], factor * scale))
    return {
      placeX: time.interpolate(times(TRACKS.place, walk)),
      bobY: px('bobY', 1),
      shadow: time.interpolate(TRACKS.shadow),
      sway: time.interpolate(degrees(TRACKS.sway)),
      leftFootX: px('leftSwing', 7),
      leftFootY: px('leftLift', -14),
      leftFootTurn: time.interpolate(degrees(TRACKS.leftSwing, -9)),
      rightFootX: px('rightSwing', 7),
      rightFootY: px('rightLift', -14),
      rightFootTurn: time.interpolate(degrees(TRACKS.rightSwing, -9)),
      arm: time.interpolate(degrees(TRACKS.arm)),
      forearm: time.interpolate(degrees(TRACKS.forearm)),
      swish: time.interpolate(TRACKS.swish),
      mouth: time.interpolate(TRACKS.mouth),
      blink: time.interpolate(TRACKS.blink),
      pupils: px('pupils', 1),
    }
  }, [time, scale, walk])

  // A layer is turned or scaled around its own middle. To do it around a point of the drawing, the
  // point is moved to the middle first and back afterwards.
  const around = (x: number, y: number, change: Change): (Change | Shift)[] => {
    const dx = (x - VIEW.x - VIEW.width / 2) * scale
    const dy = (y - VIEW.y - VIEW.height / 2) * scale
    return [{ translateX: dx }, { translateY: dy }, change, { translateX: -dx }, { translateY: -dy }]
  }

  const layer = { position: 'absolute' as const, left: 0, top: 0, width, height }
  // Every layer holds a drawing of the full size, with only its own part drawn in it.
  const size = { width, height }

  return (
    <View style={{ width: width + walk, height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[layer, { transform: [{ translateX: moves.placeX }] }]}>
        <Animated.View style={[layer, { transform: around(182, 365, { scaleX: moves.shadow }) }]}>
          <Drawing {...size}>
            <Ellipse cx={182} cy={365} rx={80} ry={9} fill={INK} opacity={0.16} />
          </Drawing>
        </Animated.View>

        <Animated.View style={[layer, { transform: [{ translateX: moves.leftFootX }, { translateY: moves.leftFootY }, ...around(150, 296, { rotate: moves.leftFootTurn })] }]}>
          <Drawing {...size}>
            <Path d="M150 286 V322 Q150 344 141 350" {...LIMB} />
            <Ellipse cx={131} cy={354} rx={19} ry={9.5} fill={INK} />
          </Drawing>
        </Animated.View>
        <Animated.View style={[layer, { transform: [{ translateX: moves.rightFootX }, { translateY: moves.rightFootY }, ...around(212, 296, { rotate: moves.rightFootTurn })] }]}>
          <Drawing {...size}>
            <Path d="M212 286 V322 Q212 344 221 350" {...LIMB} />
            <Ellipse cx={231} cy={354} rx={19} ry={9.5} fill={INK} />
          </Drawing>
        </Animated.View>

        {/* Everything above the legs breathes together and leans together. */}
        <Animated.View style={[layer, { transform: [{ translateY: moves.bobY }] }]}>
          <Animated.View style={[layer, { transform: around(180, 300, { rotate: moves.sway }) }]}>
            <Animated.View style={[layer, { opacity: moves.swish }]}>
              <Drawing {...size}>
                <Path d="M336 76 q11 12 7 28" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
                <Path d="M277 62 q-10 8 -10 20" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
              </Drawing>
            </Animated.View>

            {/* The left arm rests on the hip. Both arms sit behind the body. */}
            <View style={layer}>
              <Drawing {...size}>
                <Path d="M99 172 L58 204 L90 238" {...LIMB} />
              </Drawing>
            </View>
            <Animated.View style={[layer, { transform: around(261, 170, { rotate: moves.arm }) }]}>
              <Drawing {...size}>
                <Path d="M261 170 L300 196" {...LIMB} />
              </Drawing>
              <Animated.View style={[layer, { transform: around(300, 196, { rotate: moves.forearm }) }]}>
                <Drawing {...size}>
                  <Path d="M300 196 L313 240" {...LIMB} />
                  <G transform="translate(313 240) rotate(-16.7)">
                    <Glove fill={INK} stroke={INK} strokeWidth={6.5} strokeLinejoin="round" />
                    <Glove fill="#ffffff" />
                    <Path d="M-6 31 v9 M0.5 33 v9 M7 31 v9" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" opacity={0.55} />
                  </G>
                </Drawing>
              </Animated.View>
            </Animated.View>

            <View style={layer}>
              <Drawing {...size}>
                <Rect x={104} y={67} width={170} height={240} rx={24} fill={SIDE} stroke={INK} strokeWidth={5} />
                <Rect x={95} y={60} width={170} height={240} rx={24} fill={BODY} stroke={INK} strokeWidth={5} />
                <Path d="M112 71 H150" fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" opacity={0.35} />
                <Rect x={196} y={68} width={50} height={8} rx={3} fill={INK} />
                <Path d="M208.5 69 v6 M221 69 v6 M233.5 69 v6" fill="none" stroke="#3F6C73" strokeWidth={1.5} />
                <Rect x={113} y={82} width={134} height={72} rx={11} fill={SCREEN} stroke={INK} strokeWidth={4} />
                <Path d="M146 92 q11 -6 21 -1" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
                <Path d="M193 91 q10 -5 21 1" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
                <Ellipse cx={134} cy={131} rx={7} ry={4.5} fill="#FF8FA3" opacity={0.65} />
                <Ellipse cx={226} cy={131} rx={7} ry={4.5} fill="#FF8FA3" opacity={0.65} />
                {PILLS.map(([x, fill]) => (
                  <Rect key={x} x={x} y={163} width={29} height={14} rx={5} fill={fill} stroke={INK} strokeWidth={2.5} />
                ))}
                {KEYS.map(([label, x, y, operator]) => (
                  <G key={`${x}-${y}`}>
                    <Rect x={x} y={y} width={29} height={23} rx={6} fill={operator ? OPERATOR : KEY} stroke={INK} strokeWidth={2.5} />
                    <SvgText x={x + 14.5} y={label === '.' ? y + 15 : y + 17.5} fontSize={16} fontWeight="bold" textAnchor="middle" fill={operator ? INK : '#ffffff'}>
                      {label}
                    </SvgText>
                  </G>
                ))}
                <Circle cx={90} cy={238} r={13.5} fill="#ffffff" stroke={INK} strokeWidth={3.5} />
                <Path d="M86 233 q5 2 5 9 M92 231 q5 3 4 10" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" opacity={0.55} />
              </Drawing>
            </View>

            <Animated.View style={[layer, { transform: around(180, 112, { scaleY: moves.blink }) }]}>
              <Drawing {...size}>
                <Ellipse cx={158} cy={112} rx={12.5} ry={15} fill="#ffffff" stroke={INK} strokeWidth={3.5} />
                <Ellipse cx={202} cy={112} rx={12.5} ry={15} fill="#ffffff" stroke={INK} strokeWidth={3.5} />
              </Drawing>
              <Animated.View style={[layer, { transform: [{ translateX: moves.pupils }] }]}>
                <Drawing {...size}>
                  <Circle cx={159.5} cy={114} r={7.5} fill={INK} />
                  <Circle cx={162.5} cy={110} r={2.6} fill="#ffffff" />
                  <Circle cx={203.5} cy={114} r={7.5} fill={INK} />
                  <Circle cx={206.5} cy={110} r={2.6} fill="#ffffff" />
                </Drawing>
              </Animated.View>
            </Animated.View>

            <Animated.View style={[layer, { transform: around(180, 132, { scale: moves.mouth }) }]}>
              <Drawing {...size}>
                <Path d="M164 132 Q180 151 196 132 Q180 137 164 132 Z" fill="#7A1F2B" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
                <Path d="M174 139.5 Q180 136.5 186 139.5 Q180 142.5 174 139.5 Z" fill="#F27C8A" />
              </Drawing>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  )
}

type Moving = Animated.AnimatedInterpolation<string | number>
type Change = { rotate: Moving } | { scale: Moving } | { scaleX: Moving } | { scaleY: Moving }
type Shift = { translateX: number } | { translateY: number }

function Drawing({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  return (
    <Svg width={width} height={height} viewBox={VIEW_BOX}>
      {children}
    </Svg>
  )
}

const LIMB = { fill: 'none', stroke: INK, strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

// The four coloured buttons under the display: x position and colour.
const PILLS: [number, string][] = [
  [113, '#F0635A'],
  [148, '#63C26B'],
  [183, '#63C26B'],
  [218, OPERATOR],
]

// The keys: label, x, y, and whether it is one of the orange operator keys.
const KEYS: [string, number, number, boolean][] = [
  ['7', 113, 186, false], ['8', 148, 186, false], ['9', 183, 186, false], ['÷', 218, 186, true],
  ['4', 113, 213, false], ['5', 148, 213, false], ['6', 183, 213, false], ['×', 218, 213, true],
  ['1', 113, 240, false], ['2', 148, 240, false], ['3', 183, 240, false], ['−', 218, 240, true],
  ['0', 113, 267, false], ['.', 148, 267, false], ['=', 183, 267, true], ['+', 218, 267, true],
]

// The white glove, drawn around the wrist at 0,0: a cuff, the palm, four fingers and the thumb.
// It is drawn twice, first as a dark outline and then in white on top.
function Glove(look: { fill: string; stroke?: string; strokeWidth?: number; strokeLinejoin?: 'round' }) {
  return (
    <G>
      <Rect x={-9} y={-4} width={18} height={13} rx={5} {...look} />
      <Ellipse cx={0} cy={19} rx={15.5} ry={14} {...look} />
      <Rect x={-15.2} y={22} width={8.4} height={22} rx={4.2} transform="rotate(15 -11 24)" {...look} />
      <Rect x={-8.2} y={25} width={8.4} height={25} rx={4.2} transform="rotate(5 -4 26)" {...look} />
      <Rect x={-0.2} y={25} width={8.4} height={25} rx={4.2} transform="rotate(-5 4 26)" {...look} />
      <Rect x={6.8} y={22} width={8.4} height={22} rx={4.2} transform="rotate(-15 11 24)" {...look} />
      <Ellipse cx={17} cy={12} rx={5.2} ry={9.5} transform="rotate(-40 17 12)" {...look} />
    </G>
  )
}
