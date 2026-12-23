/** Longest value the API accepts per free-text field; the inputs set them as `maxlength`. */
export const FIELD_MAX = {
  note: 500,
  driverPhone: 30,
  poNumber: 30,
  supplierName: 200,
  truckPlate: 30,
  cancelReason: 200,
} as const

const NOTE_COUNTER_WITHIN = 50

/** "450/500" once a note is within 50 characters of its limit, else ''. */
export function noteCounter(note: string): string {
  return note.length >= FIELD_MAX.note - NOTE_COUNTER_WITHIN ? `${note.length}/${FIELD_MAX.note}` : ''
}
