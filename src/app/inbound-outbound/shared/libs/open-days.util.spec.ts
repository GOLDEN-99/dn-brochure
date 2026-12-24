import { addDays, closedDayText, closedWeekdaysNote, isClosedDay, nextOpenDay } from './open-days.util';

// 2026-12-27 is a Sunday.
describe('open days', () => {
  it('adds days across a month and a year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2026-12-21', 0)).toBe('2026-12-21')
  })

  it('knows a closed Sunday from an open Monday', () => {
    expect(isClosedDay('2026-12-27', [0])).toBeTrue()
    expect(isClosedDay('2026-12-28', [0])).toBeFalse()
  })

  it('closes nothing when the list is empty or missing', () => {
    expect(isClosedDay('2026-12-27', [])).toBeFalse()
    expect(isClosedDay('2026-12-27', undefined)).toBeFalse()
    expect(isClosedDay('', [0])).toBeFalse()
    expect(nextOpenDay('2026-12-27', undefined, '2026-12-31')).toBe('2026-12-27')
  })

  it('finds the first open day, the given one included', () => {
    expect(nextOpenDay('2026-12-27', [0], '2026-12-31')).toBe('2026-12-28')
    expect(nextOpenDay('2026-12-28', [0], '2026-12-31')).toBe('2026-12-28')
    expect(nextOpenDay('2026-12-26', [6, 0, 1], '2026-12-31')).toBe('2026-12-29')
  })

  it('finds none when every day up to the last one is closed', () => {
    expect(nextOpenDay('2026-12-26', [6, 0], '2026-12-27')).toBeNull()
    expect(nextOpenDay('2026-12-27', [0, 1, 2, 3, 4, 5, 6], '2027-02-01')).toBeNull()
  })

  it('names the closed weekday in the messages', () => {
    expect(closedDayText('2026-12-27')).toBe('คลังไม่รับสินค้าวันอาทิตย์ กรุณาเลือกวันอื่น')
    expect(closedWeekdaysNote([0])).toBe('คลังปิดรับสินค้าทุกวันอาทิตย์')
    expect(closedWeekdaysNote([6, 0])).toBe('คลังปิดรับสินค้าทุกวันเสาร์ และวันอาทิตย์')
    expect(closedWeekdaysNote([])).toBeNull()
    expect(closedWeekdaysNote(undefined)).toBeNull()
  })
})
