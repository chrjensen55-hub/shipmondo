import { describe, expect, it, vi } from 'vitest'
import { agreementAnswer, bookOnAgreement, isNoOwnAgreementError, isOwnAgreementOnlyError } from './agreements'

// Shipmondo's own words, from a tablet at Pak og Send Borups Allé (2 Dec 2026) and from the sandbox.
const NO_OWN = 'Own agreement Customer number has not been found for shipping agent dao, sender country DK, receiver country DK, product code DAO_STH'
const OWN_ONLY = 'Not possible to calculate price. Check that product_code, service_codes, parcels, sender and receiver are correct and try again. (daoHOME (afhentet) is only available with own agreement.)'

describe('reading Shipmondo answers', () => {
  it('knows the answer for an account without an own agreement', () => {
    expect(isNoOwnAgreementError(new Error(NO_OWN))).toBe(true)
    expect(isNoOwnAgreementError(new Error(`Not possible to calculate price. (${NO_OWN})`))).toBe(true)
  })

  it('does not take other refusals for a missing agreement', () => {
    expect(isNoOwnAgreementError(new Error('Receiver postal code is invalid'))).toBe(false)
    expect(isNoOwnAgreementError(new Error(OWN_ONLY))).toBe(false)
    expect(isNoOwnAgreementError(undefined)).toBe(false)
  })

  it('knows the answer for a product that only exists on an own agreement', () => {
    expect(isOwnAgreementOnlyError(new Error(OWN_ONLY))).toBe(true)
    expect(isOwnAgreementOnlyError(new Error(NO_OWN))).toBe(false)
  })

  it('turns a test price into yes, no or unknown', () => {
    expect(agreementAnswer({ ok: true }, 'own')).toBe(true)
    expect(agreementAnswer({ ok: true }, 'shipmondo')).toBe(true)
    expect(agreementAnswer({ ok: false, error: new Error(NO_OWN) }, 'own')).toBe(false)
    expect(agreementAnswer({ ok: false, error: new Error(OWN_ONLY) }, 'shipmondo')).toBe(false)
    // Any other refusal says nothing about the agreement.
    expect(agreementAnswer({ ok: false, error: new Error('At least one of the following services are required') }, 'own')).toBe(null)
    expect(agreementAnswer({ ok: false, error: new Error(NO_OWN) }, 'shipmondo')).toBe(null)
  })
})

describe('bookOnAgreement', () => {
  it('books on the chosen agreement when Shipmondo accepts it', async () => {
    const book = vi.fn(async (own: boolean) => `booked own=${own}`)
    expect(await bookOnAgreement(book, { ownAgreement: true, chosenInApp: true })).toEqual({ booked: 'booked own=true', ownAgreement: true, switched: false })
    expect(await bookOnAgreement(book, { ownAgreement: false, chosenInApp: true })).toEqual({ booked: 'booked own=false', ownAgreement: false, switched: false })
    expect(book).toHaveBeenCalledTimes(2)
  })

  it("moves the parcel to Shipmondo's agreement when nobody chose and the account has no own agreement (Borups Allé and dao)", async () => {
    const book = vi.fn(async (own: boolean) => {
      if (own) throw new Error(NO_OWN)
      return 'booked on Shipmondo'
    })
    expect(await bookOnAgreement(book, { ownAgreement: true, chosenInApp: false })).toEqual({ booked: 'booked on Shipmondo', ownAgreement: false, switched: true })
    expect(book.mock.calls.map(([own]) => own)).toEqual([true, false])
  })

  it('never changes a choice that was made in the app', async () => {
    const book = vi.fn(async () => {
      throw new Error(NO_OWN)
    })
    await expect(bookOnAgreement(book, { ownAgreement: true, chosenInApp: true })).rejects.toThrow('Own agreement')
    expect(book).toHaveBeenCalledTimes(1)
  })

  it('does not try again after any other refusal, so a parcel is never booked twice', async () => {
    const book = vi.fn(async () => {
      throw new Error('Receiver postal code is invalid')
    })
    await expect(bookOnAgreement(book, { ownAgreement: true, chosenInApp: false })).rejects.toThrow('postal code')
    expect(book).toHaveBeenCalledTimes(1)
  })

  it("has nothing to fall back to when the parcel was already on Shipmondo's agreement", async () => {
    const book = vi.fn(async () => {
      throw new Error(NO_OWN)
    })
    await expect(bookOnAgreement(book, { ownAgreement: false, chosenInApp: false })).rejects.toThrow()
    expect(book).toHaveBeenCalledTimes(1)
  })
})
