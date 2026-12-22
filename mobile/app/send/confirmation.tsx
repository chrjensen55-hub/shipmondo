import { useCallback, useRef, useState } from 'react'
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { ActivityIndicator, BackHandler, Image, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CircleCheck, CheckCircle2 } from 'lucide-react-native'
import { Button } from '@/components/Button'
import { PrintProgressBar } from '@/components/PrintProgressBar'
import { useWizard } from '@/lib/wizard-context'
import { api, ApiError } from '@/lib/api'
import { printZplViaBluetooth } from '@/lib/zebraBluetooth'
import { useLang } from '@/lib/i18n'
import { base64ToUtf8 } from '@/lib/base64'
import { useTapOnce } from '@/lib/useTapOnce'

/* eslint-disable @typescript-eslint/no-require-imports */
const printImage = require('../../assets/images/print-step.png')
/* eslint-enable @typescript-eslint/no-require-imports */

type PrintState = 'ready' | 'preparing' | 'printing' | 'printed' | 'failed'

// The booking already exists by the time this screen shows. The flow is Print Label → printed →
// Exit; Exit is the only way out once the label is printed, and it prepares the app for the next
// shipment without touching the booking itself. Hardware back is swallowed so the wizard can't be
// re-entered and used to create a duplicate booking.
export default function Confirmation() {
  const router = useRouter()
  const { reset } = useWizard()
  const tr = useLang()
  const { reference, tracking, shipmentId, customerPrice } = useLocalSearchParams<{ reference: string; tracking: string; shipmentId: string; customerPrice: string }>()
  const [state, setState] = useState<PrintState>('ready')
  const [printProgress, setPrintProgress] = useState(0)
  const [error, setError] = useState('')
  // Exit shows a spinner at once and counts only one tap.
  const tap = useTapOnce()
  // Set the moment Print is tapped, so two quick taps can never print two labels.
  const printStarted = useRef(false)

  async function printLabel() {
    if (printStarted.current) return
    if (!shipmentId) {
      setError(tr.labelNotAvailable)
      setState('failed')
      return
    }
    printStarted.current = true
    setError('')
    setPrintProgress(0)
    setState('preparing')
    try {
      const labels = await api<{ base64: string; file_format: string }[]>(`/api/shipments/${shipmentId}/labels?format=zpl`)
      const label = labels[0]
      if (!label) throw new Error(tr.labelNotAvailable)
      setState('printing')
      await printZplViaBluetooth(base64ToUtf8(label.base64), setPrintProgress)
      setState('printed')
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : tr.printError)
      setState('failed')
    } finally {
      printStarted.current = false
    }
  }

  function exit() {
    reset()
    router.dismissAll()
    router.replace('/send')
  }

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true)
      return () => sub.remove()
    }, []),
  )

  const busy = state === 'preparing' || state === 'printing'

  return (
    <SafeAreaView className="flex-1 bg-cream" edges={['top', 'bottom']}>
      {/* iOS has no Back button to block, but a swipe from the left edge would go back the same way. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <ScrollView contentContainerClassName="flex-grow justify-center gap-6 px-6 pb-10 pt-20" className="flex-1">
        <View className="items-center gap-3">
          <CircleCheck color="#22A05B" size={72} strokeWidth={1.5} />
          <Text className="text-center text-2xl font-bold text-ink sm:text-3xl" accessibilityRole="header">
            {tr.shipmentCreated}
          </Text>
          <Text className="text-center text-sm text-muted sm:text-base">{tr.bookedReady}</Text>
        </View>

        <View className="w-full max-w-md gap-3.5 self-center rounded-md border border-line bg-white p-5 sm:max-w-lg sm:p-6">
          <Row label={tr.reference} value={reference} />
          <Row label={tr.trackingNumber} value={tracking} />
          <Row label={tr.total} value={`${customerPrice} DKK`} />
        </View>

        <View className="w-full max-w-md gap-4 self-center sm:max-w-lg">
          {state === 'printed' ? (
            <View className="gap-4">
              <View className="flex-row items-center justify-center gap-2 rounded-md bg-success-bg p-3.5">
                <CheckCircle2 size={22} color="#22A05B" />
                <Text className="text-lg font-bold text-success" accessibilityRole="alert">
                  {tr.labelPrintedSuccess}
                </Text>
              </View>
              <Button label={tr.exitAction} variant="neutral" size="lg" onPress={() => tap.run('exit', exit)} loading={tap.busy === 'exit'} />
            </View>
          ) : state === 'printing' ? (
            <PrintProgressBar progress={printProgress} />
          ) : state === 'preparing' ? (
            <View className="min-h-[54px] flex-row items-center justify-center gap-3 rounded-[10px] bg-ocean px-6">
              <ActivityIndicator color="#ffffff" />
              <Text className="text-base font-medium text-white">{tr.preparingLabel}</Text>
            </View>
          ) : (
            <View className="gap-3">
              <Image source={printImage} resizeMode="contain" className="h-28 w-28 self-center sm:h-36 sm:w-36" alt="" />
              <Button label={tr.printLabel} variant="primary" size="lg" onPress={printLabel} disabled={busy} accessibilityLabel={tr.printLabel} />
            </View>
          )}
          {state === 'failed' && error ? (
            <View className="rounded-sm bg-error-bg p-3.5">
              <Text className="text-center text-sm font-medium text-error" accessibilityRole="alert">
                {error}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="text-sm text-muted sm:text-base">{label}</Text>
      {/* The value takes the rest of the line instead of being exactly as wide as its words: a text
          that fits exactly can lose its last word ("DKK") on some tablets (see PriceText). */}
      <Text className="flex-1 text-right text-sm font-bold text-ink sm:text-base">{value}</Text>
    </View>
  )
}
