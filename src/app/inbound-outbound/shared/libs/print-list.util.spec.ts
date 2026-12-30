import { TReceivingBoard, TVisit } from '../types/receiving.type';
import { buildPrintRows } from './print-list.util';

const visit = (id: number, over: Partial<TVisit> = {}): TVisit => ({
  id, warehouseCode: 'BMS', visitDate: '2026-11-25', queueNo: null, source: 'BOOKED', status: 'BOOKED',
  supplierName: 'ผู้ส่ง ' + id, compCode: null, compType: null, carriesDn: true, carriesHu: false,
  billCount: 3, sizeClass: 'M', units: 1, windowId: 1, windowLabel: '10:00–12:00', punctuality: null,
  hasPriority: false, queuePosition: null, truckPlate: null, driverPhone: null, note: null,
  gateId: null, gateName: null, arrivedAt: null, calledAt: null, finishedAt: null,
  waitMinutes: null, unloadMinutes: null, cancelReason: null, orders: [],
  ...over,
})

const board = (over: Partial<TReceivingBoard> = {}): TReceivingBoard => ({
  warehouseCode: 'BMS', visitDate: '2026-11-25', serverNow: '2026-11-24T17:00:00',
  summary: { booked: 0, waiting: 0, unloading: 0, done: 0, cancelled: 0, isBusy: false },
  queue: [], gates: [], expected: [], done: [], cancelled: [],
  ...over,
})

describe('buildPrintRows', () => {
  it('groups by window in time order, then walk-ins by queue number, then cancelled', () => {
    const walkIn = { source: 'WALK_IN' as const, windowId: null, windowLabel: null }
    const rows = buildPrintRows(board({
      cancelled: [visit(9, { status: 'CANCELLED', windowLabel: '08:00–10:00', cancelReason: 'เลื่อนส่ง' })],
      queue: [visit(5, { ...walkIn, status: 'WAITING', queueNo: 2 }), visit(2, { status: 'WAITING', queueNo: 3 })],
      expected: [visit(3, { windowLabel: '13:00–15:00' }), visit(1)],
      gates: [{ id: 7, gateName: '7', isActive: true, unloading: [visit(4, { ...walkIn, status: 'UNLOADING', queueNo: 1 })] }],
      done: [visit(6, { status: 'DONE', windowLabel: '08:00–10:00', queueNo: 4 })],
    }))

    expect(rows.map(r => r.visitId)).toEqual([6, 2, 1, 3, 4, 5, 9])
    expect(rows.map(r => r.startsGroup)).toEqual([true, true, false, true, true, false, true])
    expect(rows.map(r => r.group)).toEqual(['booked', 'booked', 'booked', 'booked', 'walkIn', 'walkIn', 'cancelled'])
    expect(rows[4].windowLabel).toBe('ไม่ได้จอง')
    expect(rows[6].cancelReason).toBe('เลื่อนส่ง')
  })

  it('leaves arrival, gate, release and queue number empty for a truck that has not arrived', () => {
    const [row] = buildPrintRows(board({ expected: [visit(1, {
      orders: [{ compType: 'HU', orderNumb: '123' }, { compType: 'DN', orderNumb: 'D7' }],
      sizeClass: 'L', note: 'ยาเย็น', createdBy: 'SUPPLIER', billCount: 8,
    })] }))

    expect(row).toEqual(jasmine.objectContaining({
      queueNo: '', phone: '', arrivedAt: '', gateName: '', finishedAt: '',
      orders: 'HU 123, DN D7', note: 'ยาเย็น', billCount: 8, sizeLabel: 'ใหญ่', gateTypeLabel: 'รถใหญ่',
      bookedBy: 'ซัพพลายเออร์', status: 'จองแล้ว',
    }))
  })

  it('fills what is known for a finished truck, with the edited marker', () => {
    const [row, plain] = buildPrintRows(board({ done: [
      visit(1, { status: 'DONE', queueNo: 1, arrivedAt: '2026-11-25T09:50:00', gateName: '7', finishedAt: '2026-11-25T11:20:00', finishEditedBy: '4065', createdBy: '1001' }),
      visit(2, { status: 'DONE', queueNo: 2, finishedAt: '2026-11-25T11:30:00' }),
    ] }))

    expect(row).toEqual(jasmine.objectContaining({
      queueNo: '1', arrivedAt: '09:50', gateName: '7', finishedAt: '11:20', editedMarker: 'แก้ไขเวลาโดย 4065', bookedBy: '1001', orders: 'DN',
    }))
    expect(plain.editedMarker).toBe('')
  })

  it('carries the driver phone when the visit has one', () => {
    const [row] = buildPrintRows(board({ expected: [visit(1, { driverPhone: '081-234-5678' })] }))

    expect(row.phone).toBe('081-234-5678')
  })

  it('prints a supplier cancellation in Thai and any other reason unchanged', () => {
    const rows = buildPrintRows(board({ cancelled: [
      visit(1, { status: 'CANCELLED', cancelReason: 'supplier' }),
      visit(2, { status: 'CANCELLED', cancelReason: 'ผู้จำหน่ายเลื่อนส่ง' }),
    ] }))

    expect(rows.map(r => r.cancelReason)).toEqual(['ยกเลิกโดยซัพพลายเออร์', 'ผู้จำหน่ายเลื่อนส่ง'])
  })

  it('is empty for a day with no trucks', () => {
    expect(buildPrintRows(board())).toEqual([])
  })
})
