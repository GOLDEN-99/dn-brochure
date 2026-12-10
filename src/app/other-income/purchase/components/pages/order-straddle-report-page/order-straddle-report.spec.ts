import { TOrderStraddleContract, TOrderStraddleReceipt } from '../../../../shared/types/other-income.type';
import { flattenOrderStraddle } from './order-straddle-report';

const receipt = (receNumb: string, overrides: Partial<TOrderStraddleReceipt> = {}): TOrderStraddleReceipt => ({
  receNumb,
  orderNumb: 'PO1',
  billNumb: 'INV-1',
  billDate: '2026-03-30',
  receDate: '2026-04-02',
  amount: 100,
  status: 'CrossesSettlement',
  settlementId: 12,
  ...overrides,
})

const contract = (contractId: number, receipts: TOrderStraddleReceipt[]): TOrderStraddleContract => ({
  contractId,
  compCode: '1234',
  compName: null,
  compType: 'HU',
  contractLabelId: 3,
  contractLabelName: 'DC',
  settlementPeriod: 3,
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  totalAmount: 0,
  crossesSettlementAmount: 0,
  crossesContractEndAmount: 0,
  openPeriodAmount: 0,
  crossedSettlements: [],
  receipts,
})

describe('flattenOrderStraddle', () => {
  it('returns one row per receipt with the contract columns repeated', () => {
    const rows = flattenOrderStraddle([
      contract(4, [receipt('R1'), receipt('R2', { amount: 50 })]),
      contract(5, [receipt('R3')]),
    ])

    expect(rows.map(r => [r.contractId, r.receNumb, r.receiptAmount])).toEqual([[4, 'R1', 100], [4, 'R2', 50], [5, 'R3', 100]])
    expect(rows[1]).toEqual(jasmine.objectContaining({ compCode: '1234', contractLabelName: 'DC', startDate: '2026-01-01', endDate: '2026-12-31', compType: 'HU' }))
  })

  it('keeps null supplier name, bill number and settlement as null', () => {
    const [row] = flattenOrderStraddle([contract(4, [receipt('R1', { billNumb: null, settlementId: null, status: 'OpenPeriod' })])])

    expect(row.compName).toBeNull()
    expect(row.billNumb).toBeNull()
    expect(row.settlementId).toBeNull()
  })

  it('yields no rows for a contract without receipts or for no contracts', () => {
    expect(flattenOrderStraddle([contract(4, [])])).toEqual([])
    expect(flattenOrderStraddle([])).toEqual([])
  })
})
