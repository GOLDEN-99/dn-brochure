// Shapes of other-income-api `/inbound-outbound/po-emails/{compType}/{orderNumb}/booking` (purchasing books for a PO).
import { TCompType } from './receiving.type';
import {
  TExtraOrderRow,
  TSupplierAvailability,
  TSupplierBookingInfo,
  TSupplierCurrentBooking,
  TSupplierOrderRef,
} from './supplier.type';

export type TPoRef = { compType: TCompType, orderNumb: string }

/** The supplier's booking info plus how the API places a booking when no window is chosen. `bookableFrom` is today for staff. */
export type TPoBookingInfo = TSupplierBookingInfo & {
  /** Days after `bookableFrom` the API books when no date is given. */
  fallbackDaysAhead: number
  /** How many days (the first included) the API tries before it answers 409. */
  fallbackTries: number
}

/** `visitDate` and `windowId` null: the API picks the last window of the fallback day. */
export type TPoBookReq = {
  visitDate: string | null
  windowId: number | null
  billCount: number | null
  extraOrders: TSupplierOrderRef[] | null
  note: string | null
  createdBy: string
}

export type TPoBookRes = { booking: TSupplierCurrentBooking, fallbackUsed: boolean }
/** `visitId` is the booking on screen; the API refuses when the PO's active booking is a different one. */
export type TPoCancelReq = { cancelledBy: string, visitId: number }

/** The window list of the chosen date: `loading` until the API answers, `failed` keeps the form usable with "no window". */
export type TAvailabilityState =
  | { kind: 'loading' }
  | { kind: 'ready', rows: TSupplierAvailability[] }
  | { kind: 'failed', message: string }

/**
 * The window staff chose. `auto` ("no window": the API picks the last one of the day) is only the initial
 * state or an explicit press; `unset` is a chosen window that stopped being usable and blocks saving.
 */
export type TWindowChoice =
  | { kind: 'auto' }
  | { kind: 'window', id: number }
  | { kind: 'unset', reason: string }

/** Where the cancel button of a booked PO is: not touched, waiting for the second click, or sent. */
export type TCancelStep = 'idle' | 'armed' | 'sending'

/** The one state of the booking panel: do not add booleans beside it. */
export type TPoBookingPanel =
  | { kind: 'closed' }
  | { kind: 'loading', ref: TPoRef }
  | { kind: 'error', ref: TPoRef, message: string }
  | { kind: 'form', info: TPoBookingInfo, availability: TAvailabilityState, error: string | null }
  | { kind: 'saving', info: TPoBookingInfo, availability: TAvailabilityState }
  | {
    kind: 'booked'
    info: TPoBookingInfo
    booking: TSupplierCurrentBooking
    /**
     * Set only right after this screen's own save; null for a booking that was read. `fallbackUsed`: the API
     * chose the slot itself (no window picked, or the day was full).
     */
    saved: { fallbackUsed: boolean } | null
    cancel: TCancelStep
    cancelError: string | null
  }

export type TPoBookingForm = {
  date: string
  window: TWindowChoice
  billCount: string
  extraRows: TExtraOrderRow[]
  note: string
}

export type TPoBookReqResult =
  | { ok: true, req: TPoBookReq }
  | { ok: false, message: string }
