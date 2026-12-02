import { computed, inject, signal, WritableSignal } from '@angular/core';
import { Observable } from 'rxjs';
import { z } from 'zod';
import { ToastService } from '../../../../../service/toast/toast.service';

/** One master option (contract label or income label) in a field-name-neutral shape. */
export type TMasterOption<T extends string> = {
  id: number
  name: string
  type: T
  isActive: boolean
}

export type TMasterOptionSectionConfig<T extends string> = {
  /** Display order of the type groups, and the add form's type choices. */
  types: readonly T[]
  typeLabels: Record<T, string>
  options: () => TMasterOption<T>[]
  create: (name: string, type: T) => Observable<unknown>
  remove: (id: number) => Observable<unknown>
}

/** Mirrors the API's 400 rules for the name (blank, longer than 255). */
export const masterOptionNameSchema = z.string().trim()
  .min(1, 'กรุณากรอกชื่อ')
  .max(255, 'ชื่อต้องไม่เกิน 255 ตัวอักษร')

const apiError = (err: any): string => err?.error?.error ?? 'เกิดข้อผิดพลาด'

/**
 * State of one section of the options page: the add form, the grouped list,
 * and the two-step hide. A plain class like `ContractListController`, built in
 * an injection context (a component field initializer) so it can inject the toast.
 */
export class MasterOptionSection<T extends string> {
  private readonly toast = inject(ToastService)

  /** The add form's type choices, in display order. */
  readonly typeOptions: ReadonlyArray<{ value: T, label: string }>

  readonly name = signal('')
  readonly type: WritableSignal<T>
  /** Validation shows only after the first submit, not while the field is still empty. */
  readonly submitted = signal(false)
  readonly nameError = computed(() => {
    const result = masterOptionNameSchema.safeParse(this.name())
    return result.success ? null : result.error.issues[0].message
  })
  readonly saving = signal(false)
  /** The API's `error` text from the last failed add or hide. */
  readonly error = signal<string | null>(null)

  /** Row waiting for the user to confirm the hide. */
  readonly confirmingId = signal<number | null>(null)
  readonly removingId = signal<number | null>(null)

  readonly groups = computed(() => this.typeOptions.map(({ value: type, label }) => {
    const rows = this.config.options().filter(o => o.type === type)
    return {
      type,
      label,
      active: rows.filter(o => o.isActive),
      hidden: rows.filter(o => !o.isActive),
    }
  }))

  constructor(private readonly config: TMasterOptionSectionConfig<T>) {
    this.typeOptions = config.types.map(value => ({ value, label: config.typeLabels[value] }))
    this.type = signal<T>(config.types[0])
  }

  /** Takes the raw `<select>` value; anything outside this section's types is ignored. */
  selectType(value: string): void {
    const type = this.config.types.find(t => t === value)
    if (type) this.type.set(type)
  }

  submit(): void {
    this.submitted.set(true)
    const parsed = masterOptionNameSchema.safeParse(this.name())
    if (!parsed.success || this.saving()) return
    this.saving.set(true)
    this.error.set(null)
    this.config.create(parsed.data, this.type()).subscribe({
      next: () => {
        this.toast.success(`เพิ่ม "${parsed.data}" เรียบร้อย`)
        this.name.set('')
        this.submitted.set(false)
        this.saving.set(false)
      },
      error: (err) => {
        this.error.set(apiError(err))
        this.saving.set(false)
      },
    })
  }

  askHide(id: number): void {
    this.confirmingId.set(id)
  }

  cancelHide(): void {
    this.confirmingId.set(null)
  }

  confirmHide(option: { id: number, name: string }): void {
    if (this.removingId() !== null) return
    this.removingId.set(option.id)
    this.error.set(null)
    this.config.remove(option.id).subscribe({
      next: () => {
        this.toast.success(`ปิดใช้งาน "${option.name}" เรียบร้อย`)
        this.confirmingId.set(null)
        this.removingId.set(null)
      },
      error: (err) => {
        this.error.set(apiError(err))
        this.confirmingId.set(null)
        this.removingId.set(null)
      },
    })
  }
}
