import { api } from './api'
import type { AgreementStatuses } from './locationRules'

// Asks the server what Shipmondo says about each carrier on this tablet's Shipmondo account:
// whether the account has its own agreement with the carrier, and whether the carrier can be
// booked on Shipmondo's agreement. The server asks Shipmondo for a test price; nothing is booked.
export async function fetchAgreements(): Promise<AgreementStatuses> {
  const data = await api<{ carriers?: AgreementStatuses }>('/api/agreements')
  return data.carriers ?? {}
}
