import { HttpErrorResponse } from '@angular/common/http';
import { SETTLE_MODES, TPosCardInfo, UNSET } from './pos-card-info.types';
import { filterCards, isChanged, posCardInfoErrorMessage, settleExplain, settleLabel, summarize } from './pos-card-info.util';

const card = (cardCode: string, over: Partial<TPosCardInfo> = {}): TPosCardInfo => ({
  cardCode, cardName: 'บัตร ' + cardCode, showCard: '1', cardType: 'CD', cardOrder: 1, showOffline: '1',
  reqRefNumb: '0', sapCode: 20, perCreditCharge: 0, settleMode: 'INTEG', custTypeCount: 2, ...over,
})

describe('pos-card-info util', () => {
  const rows = [
    card('0', { cardName: 'เงินสด', settleMode: 'CASH' }),
    card('1'),
    card('17', { cardName: 'Visa', settleMode: null }),
    card('18', { settleMode: 'EXTDOC' }),
  ]

  it('keeps the five modes in a fixed order', () => {
    expect(SETTLE_MODES.map(m => m.mode)).toEqual(['CASH', 'INTEG', 'MANUAL', 'EXTDOC', 'NOCHG'])
  })

  it('labels each mode, "not set" for null, and passes an unknown value through', () => {
    expect(settleLabel('MANUAL')).toBe('คีย์มือ')
    expect(settleLabel(null)).toBe('ยังไม่กำหนด')
    expect(settleLabel('ODD')).toBe('ODD')
    expect(settleExplain('NOCHG')).toContain('ไม่เรียกเก็บ')
    expect(settleExplain(null)).toContain('ไม่รับ')
  })

  it('filters by keyword on code or name and by mode, including not set', () => {
    expect(filterCards(rows, '', '').length).toBe(4)
    expect(filterCards(rows, ' visa ', '').map(r => r.cardCode)).toEqual(['17'])
    expect(filterCards(rows, '1', '').map(r => r.cardCode)).toEqual(['1', '17', '18'])
    expect(filterCards(rows, '', 'INTEG').map(r => r.cardCode)).toEqual(['1'])
    expect(filterCards(rows, '', UNSET).map(r => r.cardCode)).toEqual(['17'])
    expect(filterCards(rows, 'visa', 'CASH')).toEqual([])
  })

  it('counts rows per mode in registry order, then not set', () => {
    expect(summarize(rows).map(s => [s.filter, s.count])).toEqual([
      ['CASH', 1], ['INTEG', 1], ['MANUAL', 0], ['EXTDOC', 1], ['NOCHG', 0], [UNSET, 1],
    ])
  })

  it('treats only a different real mode as a change', () => {
    expect(isChanged('CASH', 'CASH')).toBeFalse()
    expect(isChanged('CASH', 'INTEG')).toBeTrue()
    expect(isChanged(null, '')).toBeFalse()
    expect(isChanged(null, 'CASH')).toBeTrue()
    expect(isChanged('CASH', 'BOGUS')).toBeFalse()
  })

  it('shows the API Thai text, else a status line, else null', () => {
    expect(posCardInfoErrorMessage(new HttpErrorResponse({ status: 400, error: { message: 'Validation failed', errors: { settleMode: ['วิธีรับชำระไม่ถูกต้อง'] } } }))).toBe('วิธีรับชำระไม่ถูกต้อง')
    expect(posCardInfoErrorMessage(new HttpErrorResponse({ status: 404, error: { message: 'ไม่พบรหัสบัตร' } }))).toBe('ไม่พบรหัสบัตร')
    expect(posCardInfoErrorMessage(new HttpErrorResponse({ status: 503 }))).toContain('ยังไม่พร้อม')
    expect(posCardInfoErrorMessage(new HttpErrorResponse({ status: 500 }))).toBeNull()
  })
})
