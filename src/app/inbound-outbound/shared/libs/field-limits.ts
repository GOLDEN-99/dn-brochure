/** Longest value the API accepts per free-text field; the inputs set them as `maxlength`. */
export const FIELD_MAX = {
  note: 500,
  driverPhone: 30,
  poNumber: 30,
  supplierName: 200,
  truckPlate: 30,
  cancelReason: 200,
  /** PO e-mail: the sender's note for one mail. */
  sendNote: 1000,
  /** PO e-mail: the company's standing text. */
  standingText: 2000,
  /** PO e-mail: a tester's own address on the test server. */
  testTo: 254,
} as const

const COUNTER_WITHIN = 50

/** "450/500" once a value is within 50 characters of `max`, else ''. */
export function lengthCounter(value: string, max: number): string {
  return value.length >= max - COUNTER_WITHIN ? `${value.length}/${max}` : ''
}

export function noteCounter(note: string): string {
  return lengthCounter(note, FIELD_MAX.note)
}
