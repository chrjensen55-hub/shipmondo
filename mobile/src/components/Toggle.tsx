import { Pressable, Text, View } from 'react-native'

// An on/off switch with its label and a short explanation on the left. The whole row is the touch
// target, and the words "On" / "Off" stand next to the switch so the state never depends on
// colour alone.
export function Toggle({
  label,
  hint,
  value,
  onChange,
  disabled,
  accessibilityLabel,
}: {
  label: string
  hint?: string
  value: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  accessibilityLabel?: string
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={4}
      className={`min-h-[48px] flex-row items-center justify-between gap-3 active:opacity-70 ${disabled ? 'opacity-50' : ''}`}
    >
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-ink">{label}</Text>
        {hint ? <Text className="text-sm text-muted">{hint}</Text> : null}
      </View>
      <View className="flex-row items-center gap-2">
        <Text className={`w-7 text-right text-sm font-semibold ${value ? 'text-ocean' : 'text-muted'}`}>{value ? 'On' : 'Off'}</Text>
        <View className={`h-[30px] w-[52px] justify-center rounded-full px-[3px] ${value ? 'items-end bg-ocean' : 'items-start bg-disabled'}`}>
          <View className="h-6 w-6 rounded-full bg-white" />
        </View>
      </View>
    </Pressable>
  )
}
