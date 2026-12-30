// Shapes of other-income-api `/inbound-outbound/supplier` (anonymous; a signed token stands for one PO).
import { TCompType, TSizeClass, TVisitStatus } from './receiving.type';

export type TSupplierOrderRef = { compType: TCompType, orderNumb: string }

export type TSupplierSessionReq = { compType: TCompType, orderNumb: string, totalAmount: number }
export type TSupplierSessionRes = { token: string, expiresAt: string }

export type TSupplierWindow = { id: number, label: string, startMinute: number, endMinute: number }

export type TSupplierCurrentBooking = {
  visitId: number
  visitDate: string
  windowId: number | null
  windowLabel: string | null
  status: TVisitStatus
  billCount: number
  sizeClass: TSizeClass
  orders: TSupplierOrderRef[]
}

export type TSupplierBookingInfo = {
  supplierName: string
  compType: TCompType
  orderNumb: string
  orderDate: string | null
  poOpen: boolean
  warehouseCode: string
  warehouseName: string
  sizeMMinBills: number
  sizeLMinBills: number
  bookableFrom: string
  bookableTo: string
  /** Weekdays the warehouse does not receive on, 0 = Sunday … 6 = Saturday. An older API omits it. */
  closedWeekdays?: number[]
  windows: TSupplierWindow[]
  currentBooking: TSupplierCurrentBooking | null
}

export type TSupplierAvailability = {
  windowId: number
  label: string
  capacityUnits: number
  usedUnits: number
  remainingUnits: number
}

export type TSupplierBookReq = {
  token: string
  visitDate: string
  windowId: number
  billCount: number
  extraOrders: TSupplierOrderRef[]
  driverPhone: string | null
  note: string | null
}

/** One state at a time for the booking page. */
export type TSupplierBookingView =
  | { kind: 'loading' }
  | { kind: 'invalidLink' }
  | { kind: 'unavailable' }
  | { kind: 'closedPo', info: TSupplierBookingInfo }
  | { kind: 'form', info: TSupplierBookingInfo }
  | { kind: 'booked', info: TSupplierBookingInfo, booking: TSupplierCurrentBooking }

export type TExtraOrderRow = { id: number, compType: TCompType, orderNumb: string }
