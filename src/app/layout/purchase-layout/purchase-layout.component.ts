import { Component, inject, InjectionToken, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

type TTabItem = {
  label: string
  link: string
  exact: boolean
}
export interface ITabSetting {
  tabList: TTabItem[]
}

export const TAB_TOKEN = new InjectionToken<ITabSetting>('TAB_SETTING_TOKEN');

export const STOCK_ITEM_TOKEN: ITabSetting = {
  tabList: [
    {
      label: 'เกณฑ์เดือนสั่งซื้อ',
      link: './',
      exact: true
    },
    {
      label: 'รายงาน',
      link: './report',
      exact: true
    },
  ]
}

export const QUOTA_ITEM_TOKEN: ITabSetting = {
  tabList: [
    {
      label: 'เพิ่มโควต้า',
      link: './',
      exact: true
    },
    {
      label: 'รายการโควต้า',
      link: './good-list',
      exact: true
    },
    {
      label: 'โควต้ารายร้าน',
      link: './whole-list',
      exact: true
    }
  ]
}

@Component({
  selector: 'app-purchase-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="form-wrapper">
      <ul class="nav nav-tabs" style="border: none">
        @for (tab of tabs; track $index) {
          <li class="nav-item">
            <a
              class="nav-link"
              [routerLink]="tab.link"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: tab.exact}"
              >{{tab.label}}</a
            >
          </li>
        }
      </ul>
      <div class="content">
        <router-outlet />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    .form-wrapper {
      margin: auto;
      padding: 1rem;

    }

    a.nav-link {
      color: black;
      border: none;
      margin: 0;
      &.active {
        background-color: #e0e0e0;
      }
    }

    div.content {
      background-color: #e0e0e0;
      padding: 1rem;
    }
  `
})
export class PurchaseLayoutComponent {
  private readonly token = inject(TAB_TOKEN)
  tabs = this.token.tabList
}
