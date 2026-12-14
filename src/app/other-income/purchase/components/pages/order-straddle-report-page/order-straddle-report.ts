import { TOrderStraddleContract, TOrderStraddleReceipt } from '../../../../shared/types/other-income.type';

export type TOrderStraddleFlatRow = Omit<TOrderStraddleContract, 'crossedSettlements' | 'receipts'> & TOrderStraddleReceipt & {
  receiptAmount: number
}

/** One row per receipt, with its contract's columns repeated. Contracts without receipts yield no rows. */
export function flattenOrderStraddle(contracts: readonly TOrderStraddleContract[]): TOrderStraddleFlatRow[] {
  return contracts.flatMap(({ crossedSettlements: _crossed, receipts, ...contract }) =>
    receipts.map(receipt => ({ ...contract, ...receipt, receiptAmount: receipt.amount }))
  )
}
