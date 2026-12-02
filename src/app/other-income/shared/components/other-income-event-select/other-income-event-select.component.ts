import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { SelectComponent } from '../../../../shared/components/select/select.component';
import { TContractLabel, TContractLabelType } from '../../types/other-income.type'
import { OptionComponent } from '../../../../shared/components/select/option.component';
import { OtherIncomeEventService } from '../../services/other-income-event.service';

@Component({
  selector: 'other-income-event-select',
  imports: [SelectComponent, OptionComponent, FormField],
  templateUrl: './other-income-event-select.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './other-income-event-select.component.scss',
})
export class OtherIncomeEventSelectComponent {
  private readonly otherIncomeEvent = inject(OtherIncomeEventService);
  eventList = this.otherIncomeEvent.event;
  eventType = input<TContractLabelType | null>(null);
  /** New contracts only: hidden labels are not offered. */
  renderEvent = computed(() => this.eventList().filter((event) => event.isActive && (this.eventType() === event.eventType || !this.eventType())));
  form = input.required<FieldTree<TContractLabel | null, string>>();
}
