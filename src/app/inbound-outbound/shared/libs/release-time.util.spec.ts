import { checkReleaseTime, clockLabel, editedMarker, localMinute } from './release-time.util';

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
