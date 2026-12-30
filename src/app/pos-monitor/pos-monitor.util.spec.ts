import { HttpErrorResponse } from '@angular/common/http';
import { TPosMonitorCheck, TPosMonitorRun, TPosMonitorState } from './pos-monitor.types';
import { defaultRange, openChecks, posMonitorErrorMessage, timeline, validateRange } from './pos-monitor.util';

const run = (fromTime: string, toTime: string): TPosMonitorRun => ({
  date: '2026-12-20T00:00:00', program: 'DrugFront', fromTime, toTime, bills: 1, amount: 0,
  firstBill: fromTime, lastBill: toTime, cashCodes: [], emplCodes: [],
})
const check = (key: TPosMonitorCheck['key'], state: TPosMonitorState): TPosMonitorCheck =>
  ({ key, state, openCount: 0, message: '', days: [] })

describe('pos-monitor.util', () => {
  it('defaults to the last seven days, today included, across a month end', () => {
    expect(defaultRange(new Date(2027, 0, 3))).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })

  it('accepts 31 days and refuses 32, reversed or missing dates', () => {
    expect(validateRange('2026-12-01', '2026-12-31')).toBeNull()
    expect(validateRange('2026-12-01', '2027-01-01')).toContain('31')
    expect(validateRange('2026-12-02', '2026-12-01')).toContain('ไม่เกินวันที่สิ้นสุด')
    expect(validateRange('', '2026-12-01')).not.toBeNull()
    expect(validateRange('2026-12-xx', '2026-12-20')).not.toBeNull()
    expect(validateRange('2026', '2027')).not.toBeNull()
  })

  it('lists what needs action, worst first, with a check that could not run among them', () => {
    const open = openChecks([check('CLOSE', 'WARN'), check('TILL', 'OK'), check('OFFLINE', 'UNKNOWN'), check('LOT_GAP', 'PROBLEM'), check('APP_MIX', 'NOT_STARTED')])
    expect(open.map(c => c.key)).toEqual(['LOT_GAP', 'OFFLINE', 'CLOSE'])
  })

  it('places runs on whole hours', () => {
    const t = timeline([run('08:30', '09:00'), run('09:30', '11:45')])
    expect(t.hours.map(h => h.label)).toEqual(['08:00', '09:00', '10:00', '11:00', '12:00'])
    expect(t.blocks[0].left).toBeCloseTo(12.5)
    expect(t.blocks[0].width).toBeCloseTo(12.5)
    expect(t.blocks[1].left + t.blocks[1].width).toBeCloseTo(93.75)
  })

  it('survives a day whose only bill sits on the hour, and an empty day', () => {
    expect(timeline([run('09:00', '09:00')]).blocks[0]).toEqual(jasmine.objectContaining({ left: 0, width: 0 }))
    expect(timeline([])).toEqual({ blocks: [], hours: [] })
  })

  it('shows the API message first, then one per status', () => {
    expect(posMonitorErrorMessage(new HttpErrorResponse({ status: 403, error: { message: 'จาก API' } }))).toBe('จาก API')
    expect(posMonitorErrorMessage(new HttpErrorResponse({ status: 404 }))).toContain('ยังไม่มี')
    expect(posMonitorErrorMessage(new HttpErrorResponse({ status: 0 }))).toContain('ลองใหม่')
  })
})
