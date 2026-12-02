import { HttpErrorResponse } from '@angular/common/http';
import {
  cleanExtraOrders,
  isWindowFull,
  MAX_EXTRA_ORDERS,
  parseBaht,
  thaiDateLabel,
  viewForInfo,
  viewForLoadError,
} from './supplier-booking.util';
import { TSupplierBookingInfo } from '../types/supplier.type';

const info = (over: Partial<TSupplierBookingInfo> = {}): TSupplierBookingInfo => ({
  supplierName: 'S', compType: 'HU', orderNumb: 'PO1', orderDate: null, poOpen: true, warehouseCode: 'BMS',
  warehouseName: 'W', sizeMMinBills: 2, sizeLMinBills: 6, bookableFrom: '2026-12-02', bookableTo: '2026-12-15',
  windows: [], currentBooking: null, ...over,
})

describe('supplier-booking util', () => {
  it('parses baht typed by a person', () => {
    expect(parseBaht('1,234.50')).toBe(1234.5)
    expect(parseBaht(' 1500 ')).toBe(1500)
    expect(parseBaht('฿99')).toBe(99)
    expect(parseBaht('')).toBeNull()
    expect(parseBaht('abc')).toBeNull()
    expect(parseBaht('-5')).toBeNull()
    expect(parseBaht('1.2.3')).toBeNull()
  })

  it('maps a load failure: 401 is the link, anything else is unavailable', () => {
    expect(viewForLoadError(new HttpErrorResponse({ status: 401 })).kind).toBe('invalidLink')
    expect(viewForLoadError(new HttpErrorResponse({ status: 503 })).kind).toBe('unavailable')
    expect(viewForLoadError(new HttpErrorResponse({ status: 0 })).kind).toBe('unavailable')
  })

  it('picks the view from the booking info', () => {
    expect(viewForInfo(info()).kind).toBe('form')
    expect(viewForInfo(info({ poOpen: false })).kind).toBe('closedPo')
    const booking = {
      visitId: 1, visitDate: '2026-12-03', windowId: 1, windowLabel: 'a', status: 'BOOKED' as const,
      billCount: 1, sizeClass: 'S' as const, orders: [],
    }
    expect(viewForInfo(info({ poOpen: false, currentBooking: booking })).kind).toBe('booked')
  })

  it('treats a missing or exhausted window as full', () => {
    expect(isWindowFull(undefined)).toBeTrue()
    expect(isWindowFull({ remainingUnits: 0 })).toBeTrue()
    expect(isWindowFull({ remainingUnits: 2 })).toBeFalse()
  })

  describe('cleanExtraOrders', () => {
    const own = { compType: 'HU' as const, orderNumb: 'PO1' }
    const row = (id: number, orderNumb: string, compType: 'HU' | 'DN' = 'HU') => ({ id, compType, orderNumb })

    it('drops blank rows and trims', () => {
      expect(cleanExtraOrders([row(1, ' PO2 '), row(2, '  ')], own))
        .toEqual({ ok: true, orders: [{ compType: 'HU', orderNumb: 'PO2' }] })
    })

    it('refuses a repeat and the token PO, but allows the same number at the other company', () => {
      expect(cleanExtraOrders([row(1, 'PO2'), row(2, 'PO2')], own).ok).toBeFalse()
      expect(cleanExtraOrders([row(1, 'PO1')], own).ok).toBeFalse()
      expect(cleanExtraOrders([row(1, 'PO1', 'DN')], own).ok).toBeTrue()
    })

    it('refuses more than the limit', () => {
      const rows = Array.from({ length: MAX_EXTRA_ORDERS + 1 }, (_, i) => row(i, `P${i}`))
      expect(cleanExtraOrders(rows, own).ok).toBeFalse()
    })
  })

  it('formats a date in the Buddhist year without a time zone shift', () => {
    expect(thaiDateLabel('2026-12-02')).toBe('02/12/2569')
    expect(thaiDateLabel(null)).toBe('-')
  })
})
