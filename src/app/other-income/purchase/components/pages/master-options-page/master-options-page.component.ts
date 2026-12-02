import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OtherIncomeEventService } from '../../../../shared/services/other-income-event.service';
import { OtherIncomeIncomeService } from '../../../../shared/services/other-income-income.service';
import { CONTRACT_TYPE_LABEL, INCOME_TYPE_LABEL } from '../../../../shared/libs/settlement-labels';
import { MasterOptionSection } from './master-option-section';

/**
 * Purchasing maintains the option lists shared by DN and HU: activity names
 * (contract labels) and settlement methods (income labels). Options are never
 * deleted, only hidden, so old contracts keep their label.
 */
@Component({
  selector: 'app-master-options-page',
  imports: [FormsModule],
  templateUrl: './master-options-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MasterOptionsPageComponent {
  private readonly events = inject(OtherIncomeEventService)
  private readonly incomes = inject(OtherIncomeIncomeService)

  readonly sections = [
    {
      key: 'event',
      title: 'ประเภทกิจกรรม',
      hint: 'ชื่อกิจกรรมที่เลือกตอนสร้างสัญญา แยกตามกลุ่มสัญญา',
      state: new MasterOptionSection({
        types: ['ORDER', 'BRANCH', 'PROMO'] as const,
        typeLabels: CONTRACT_TYPE_LABEL,
        options: () => this.events.event().map(e => ({ id: e.id, name: e.eventName, type: e.eventType, isActive: e.isActive })),
        create: (eventName, eventType) => this.events.create({ eventName, eventType }),
        remove: id => this.events.remove(id),
      }),
    },
    {
      key: 'income',
      title: 'วิธีรับรู้',
      hint: 'วิธีที่ซัพพลายเออร์จ่ายรายได้ แยกตามประเภทรายได้',
      state: new MasterOptionSection({
        types: ['Bill', 'FreeItem', 'Invoice', 'CreditNote'] as const,
        typeLabels: INCOME_TYPE_LABEL,
        options: () => this.incomes.income().map(i => ({ id: i.id, name: i.incomeName, type: i.incomeType, isActive: i.isActive })),
        create: (incomeName, incomeType) => this.incomes.create({ incomeName, incomeType }),
        remove: id => this.incomes.remove(id),
      }),
    },
  ]
}
