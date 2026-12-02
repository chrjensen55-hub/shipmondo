import 'server-only'
import { ShipmondoClient } from './client'
import { APP_CARRIERS, agreementAnswer, type AgreementStatus, type AppCarrier } from '@/lib/agreements'

// Asks Shipmondo, for each carrier of the app, whether this account can book on its own agreement
// and on Shipmondo's agreement. It uses POST /shipments/quote: a price for a complete booking
// request, checked by Shipmondo the same way as a booking, but nothing is booked and nothing is
// charged. (The carrier setup file would also tell, but it is about 50 MB per account.)
//
// The test parcel is 1 kg between two public addresses in Denmark, with the home product of each
// carrier (the same products as PRODUCTS_BY_DELIVERY in quotes.ts).
const TEST_PRODUCT: Record<AppCarrier, { productCode: string; serviceCodes: string }> = {
  DAO: { productCode: 'DAO_STH', serviceCodes: 'EMAIL_NT' },
  Bring: { productCode: 'BRI_HDP', serviceCodes: 'EMAIL_NT' },
  PostNord: { productCode: 'PDK_MH', serviceCodes: 'EMAIL_NT' },
  GLS: { productCode: 'GLSDK_HD', serviceCodes: 'EMAIL_NT,SMS_NT' },
}

const party = (type: 'sender' | 'receiver', address1: string, postalCode: string, city: string) => ({
  type,
  name: 'Agreement check',
  attention: 'Agreement check',
  address1,
  postal_code: postalCode,
  city,
  country_code: 'DK',
  email: 'check@example.dk',
  phone: '+45 70000000',
})

function testRequest(carrier: AppCarrier, ownAgreement: boolean) {
  const { productCode, serviceCodes } = TEST_PRODUCT[carrier]
  return {
    product_code: productCode,
    service_codes: serviceCodes,
    own_agreement: ownAgreement,
    reference: 'agreement-check',
    contents: 'Goods',
    parties: [party('sender', 'Rådhuspladsen 1', '1550', 'København V'), party('receiver', 'Rådhuspladsen 2', '8000', 'Aarhus C')],
    parcels: [{ weight: 1000, quantity: 1, length: 30, width: 20, height: 8 }],
  }
}

// The settings screen waits for this answer, so a slow Shipmondo counts as "could not be told".
const ANSWER_WITHIN_MS = 8000

async function ask(client: ShipmondoClient, carrier: AppCarrier, ownAgreement: boolean): Promise<boolean | null> {
  try {
    await client.post('/shipments/quote', testRequest(carrier, ownAgreement), AbortSignal.timeout(ANSWER_WITHIN_MS))
    return agreementAnswer({ ok: true }, ownAgreement ? 'own' : 'shipmondo')
  } catch (error) {
    return agreementAnswer({ ok: false, error }, ownAgreement ? 'own' : 'shipmondo')
  }
}

export async function checkAgreements(): Promise<Record<AppCarrier, AgreementStatus>> {
  const client = await ShipmondoClient.create()
  if (!client.isConfigured()) throw new Error('Shipmondo is not configured')
  const entries = await Promise.all(
    APP_CARRIERS.map(async (carrier) => {
      const [own, shipmondo] = await Promise.all([ask(client, carrier, true), ask(client, carrier, false)])
      return [carrier, { own, shipmondo }] as const
    }),
  )
  return Object.fromEntries(entries) as Record<AppCarrier, AgreementStatus>
}
