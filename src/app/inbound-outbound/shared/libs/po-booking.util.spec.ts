import {
  addDays,
  buildBookReq,
  cancelBlockedText,
  canCancel,
  defaultVisitDate,
  fallbackNotice,
  noWindowHint,
  panelForInfo,
  recheckWindowChoice,
} from './po-booking.util';
import { TPoBookingInfo } from '../types/po-booking.type';

const info = (over: Partial<TPoBookingInfo> = {}): TPoBookingInfo => ({
  supplierName: 'ซัพ', compType: 'HU', orderNumb: 'PO1', orderDate: '2026-12-01', poOpen: true,
  warehouseCode: 'BMS', warehouseName: 'คลัง', sizeMMinBills: 6, sizeLMinBills: 16,
  bookableFrom: '2026-12-21', bookableTo: '2027-02-19', windows: [], currentBooking: null,
  fallbackDaysAhead: 1, fallbackTries: 3,
  ...over,
})

const window2 = { kind: 'window' as const, id: 2 }
const form = (over = {}) => ({ date: '2026-12-22', window: { kind: 'auto' as const }, billCount: '1', extraRows: [], note: '', ...over })

describe('po-booking.util', () => {
  it('adds days across a month and a year end', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2026-12-21', 0)).toBe('2026-12-21')
  })

  it('defaults the date to bookableFrom + fallbackDaysAhead, inside the range', () => {
    expect(defaultVisitDate(info())).toBe('2026-12-22')
    expect(defaultVisitDate(info({ fallbackDaysAhead: 0 }))).toBe('2026-12-21')
    expect(defaultVisitDate(info({ fallbackDaysAhead: 400 }))).toBe('2027-02-19')
  })

  it('says which day and that a full day moves on, using fallbackTries', () => {
    expect(noWindowHint('2026-12-22', 3)).toContain('22/12/2569')
    expect(noWindowHint('2026-12-22', 3)).toContain('เลื่อนไปวันถัดไป')
    expect(noWindowHint('2026-12-22', 3)).toContain('3 วัน')
    expect(noWindowHint('2026-12-22', 1)).not.toContain('เลื่อนไป')
  })

  it('names the slot the system chose', () => {
    expect(fallbackNotice('2026-12-22', '13:00-17:00')).toBe('ระบบเลือกช่วงเวลาให้: 22/12/2569 13:00-17:00')
  })

  describe('buildBookReq', () => {
    it('sends no window and a null date while the default date is left alone', () => {
      const r = buildBookReq(form(), info(), '4065')
      expect(r).toEqual({
        ok: true,
        req: { visitDate: null, windowId: null, billCount: 1, extraOrders: null, note: null, createdBy: '4065' },
      })
    })

    it('sends the date when it differs from the default, or when a window is chosen', () => {
      const other = buildBookReq(form({ date: '2026-12-30' }), info(), '4065')
      expect(other.ok && other.req.visitDate).toBe('2026-12-30')
      const withWindow = buildBookReq(form({ window: window2 }), info(), '4065')
      expect(withWindow.ok && withWindow.req.visitDate).toBe('2026-12-22')
      expect(withWindow.ok && withWindow.req.windowId).toBe(2)
    })

    it('cleans extra POs and trims the note', () => {
      const r = buildBookReq(form({
        note: '  ด่วน  ',
        extraRows: [{ id: 1, compType: 'DN', orderNumb: ' D9 ' }, { id: 2, compType: 'HU', orderNumb: ' ' }],
      }), info(), '4065')
      expect(r.ok && r.req.extraOrders).toEqual([{ compType: 'DN', orderNumb: 'D9' }])
      expect(r.ok && r.req.note).toBe('ด่วน')
    })

    it('refuses a bad bill count, a repeated PO, a missing date for a window and a missing employee', () => {
      expect(buildBookReq(form({ billCount: '0' }), info(), '4065').ok).toBeFalse()
      expect(buildBookReq(form({ extraRows: [{ id: 1, compType: 'HU', orderNumb: 'PO1' }] }), info(), '4065').ok).toBeFalse()
      expect(buildBookReq(form({ window: window2, date: '' }), info(), '4065').ok).toBeFalse()
      expect(buildBookReq(form(), info(), null).ok).toBeFalse()
    })
  })

  it('keeps a chosen window only while the date has room for it', () => {
    const windows = [{ id: 2, label: '13:00-17:00', startMinute: 780, endMinute: 1020 }]
    const free = [{ windowId: 2, label: '13:00-17:00', capacityUnits: 10, usedUnits: 4, remainingUnits: 6 }]
    expect(recheckWindowChoice(window2, free, windows, '2026-12-28')).toEqual(window2)
    for (const rows of [[{ ...free[0], remainingUnits: 0 }], [], null]) {
      expect(recheckWindowChoice(window2, rows, windows, '2026-12-28').kind).toBe('unset')
    }
    expect(recheckWindowChoice({ kind: 'auto' }, [], windows, '2026-12-28')).toEqual({ kind: 'auto' })
  })

  it('refuses to build a request while no window choice is made', () => {
    expect(buildBookReq(form({ window: { kind: 'unset', reason: 'เต็มแล้ว' } }), info(), '4065')).toEqual({ ok: false, message: 'เต็มแล้ว' })
  })

  it('opens the booked view for a PO with an active booking, the form otherwise', () => {
    const current = { visitId: 1, visitDate: '2026-12-22', windowId: 2, windowLabel: 'บ่าย', status: 'BOOKED' as const, billCount: 1, sizeClass: 'S' as const, orders: [] }
    expect(panelForInfo(info({ currentBooking: current })).kind).toBe('booked')
    expect(panelForInfo(info()).kind).toBe('form')
  })

  it('allows cancel only while BOOKED and explains why otherwise', () => {
    expect(canCancel('BOOKED')).toBeTrue()
    expect(canCancel('WAITING')).toBeFalse()
    expect(cancelBlockedText('UNLOADING')).toContain('กำลังลงสินค้า')
  })
})
