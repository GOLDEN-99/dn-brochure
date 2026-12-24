import { callDateOf, checkReleaseTime, clockLabel, editedMarker, localMinute } from './release-time.util';

describe('release time', () => {
  const visit = { visitDate: '2026-11-25T00:00:00', calledAt: '2026-11-25T10:00:30' }
  const now = '2026-11-25T14:00'

  it('puts the typed time on the visit date, without offset', () => {
    expect(checkReleaseTime(visit, '11:05', now)).toEqual({ ok: true, finishedAt: '2026-11-25T11:05' })
  })

  it('accepts the minute of the gate call and the current minute', () => {
    expect(checkReleaseTime(visit, '10:00', now).ok).toBeTrue()
    expect(checkReleaseTime(visit, '14:00', now).ok).toBeTrue()
  })

  it('refuses a time before the gate call, naming it', () => {
    expect(checkReleaseTime(visit, '09:59', now))
      .toEqual({ ok: false, message: 'เวลาออกต้องไม่ก่อนเวลาที่เรียกเข้าประตู (10:00 น.)' })
  })

  it('refuses a time later than now', () => {
    expect(checkReleaseTime(visit, '14:01', now)).toEqual({ ok: false, message: 'เวลาออกต้องไม่เกินเวลาปัจจุบัน' })
  })

  it('allows any time of an earlier day', () => {
    expect(checkReleaseTime(visit, '23:00', '2026-11-26T08:00').ok).toBeTrue()
  })

  it('asks for a time when the box is empty', () => {
    expect(checkReleaseTime(visit, '', now)).toEqual({ ok: false, message: 'กรุณาระบุเวลาออก' })
  })

  describe('a truck left from an earlier day', () => {
    const later = '2026-11-27T09:00'

    it('takes the typed date, on any day from the gate call to now', () => {
      expect(checkReleaseTime(visit, '17:30', later, '2026-11-25')).toEqual({ ok: true, finishedAt: '2026-11-25T17:30' })
      expect(checkReleaseTime(visit, '08:00', later, '2026-11-26')).toEqual({ ok: true, finishedAt: '2026-11-26T08:00' })
      expect(checkReleaseTime(visit, '09:00', later, '2026-11-27').ok).toBeTrue()
    })

    it('refuses before the gate call, naming its day', () => {
      const message = 'เวลาออกต้องไม่ก่อนเวลาที่เรียกเข้าประตู (25/11 10:00 น.)'
      expect(checkReleaseTime(visit, '09:59', later, '2026-11-25')).toEqual({ ok: false, message })
      expect(checkReleaseTime(visit, '23:00', later, '2026-11-24')).toEqual({ ok: false, message })
    })

    it('refuses after now, by time or by date', () => {
      expect(checkReleaseTime(visit, '09:01', later, '2026-11-27').ok).toBeFalse()
      expect(checkReleaseTime(visit, '01:00', later, '2026-11-28').ok).toBeFalse()
    })

    it('asks for the date and the time', () => {
      expect(checkReleaseTime(visit, '11:00', later, '')).toEqual({ ok: false, message: 'กรุณาระบุวันที่ออก' })
      expect(checkReleaseTime(visit, '', later, '2026-11-25')).toEqual({ ok: false, message: 'กรุณาระบุเวลาออก' })
    })

    it('starts the date range on the day of the gate call', () => {
      expect(callDateOf(visit)).toBe('2026-11-25')
      expect(callDateOf({ visitDate: '2026-11-25T00:00:00', calledAt: '2026-11-26T07:00:00' })).toBe('2026-11-26')
      expect(callDateOf({ visitDate: '2026-11-25T00:00:00', calledAt: null })).toBe('2026-11-25')
    })
  })

  it('formats the device time and API timestamps', () => {
    expect(localMinute(new Date(2026, 0, 5, 7, 3, 59))).toBe('2026-01-05T07:03')
    expect(clockLabel('2026-11-25T09:07:45')).toBe('09:07')
    expect(clockLabel(null)).toBe('')
  })

  it('marks only an edited release time', () => {
    expect(editedMarker({ finishEditedBy: '4065' })).toBe('แก้ไขเวลาโดย 4065')
    expect(editedMarker({ finishEditedBy: null })).toBe('')
    expect(editedMarker({})).toBe('')
  })
})
