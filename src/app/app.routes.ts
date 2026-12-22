import { Routes } from '@angular/router';
import { NotfoundComponent } from './pages/notfound/notfound.component';
// Feature routes
//already review
import { BROCHURE_ROUTES } from './brochure/routes';
import { CN_ROUTES } from './cn/routes/cn.route';
import { DN_INBOUND_ROUTE, HU_INBOUND_ROUTE } from './routes/inbound.route';
import { OTHER_INCOME_ROUTES as OTHER_INCOME_ROUTES_V1 } from './routes/other-income.route';
import { OTHER_INCOME_ROUTES as OTHER_INCOME_ROUTES_V2 } from './other-income/routes/other-income.route'
import { STOCK_ITEM_ROUTES } from './routes/stock-item.route';
import { QUOTA_ITEM_ROUTES } from './routes/quota-item.route';
import { CRM_PROMOTION_ROUTE } from './routes/crm-promotion.route';
import { BRANCH_PHARMACIST_ROUTES } from './branch-pharmacist/branch-pharmacist.route';
import { INBOUND_OUTBOUND_ROUTES } from './inbound-outbound/routes/inbound-outbound.route';
import { POS_TERMINAL_ROUTES } from './pos-terminal/pos-terminal.route';
import { POS_CARD_INFO_ROUTES } from './pos-card-info/pos-card-info.route';
import { POS_MONITOR_ROUTES } from './pos-monitor/pos-monitor.route';

// Single toggle for which Other Income implementation is mounted — both
// versions register routes under the same 'other-income' path, so exactly
// one must be active at a time.
// const OTHER_INCOME_ROUTES = OTHER_INCOME_ROUTES_V2;

export const routes: Routes = [
    // Brochure & Marketing
    ...BROCHURE_ROUTES,

    // CN Project
    ...CN_ROUTES,

    // Supplier registration (DN / HU)
    ...DN_INBOUND_ROUTE,
    ...HU_INBOUND_ROUTE,

    // Other Income
    ...OTHER_INCOME_ROUTES_V1, // legacy, mounted at 'other-income'
    ...OTHER_INCOME_ROUTES_V2, // rewrite, mounted at 'v2/other-income'

    // Stock Item
    ...STOCK_ITEM_ROUTES,

    // Quota Item
    ...QUOTA_ITEM_ROUTES,

    //Crm promotion
    ...CRM_PROMOTION_ROUTE,

    // Branch drug-sale licence + assigned pharmacist (linked from HUG Inhouse)
    ...BRANCH_PHARMACIST_ROUTES,

    // Goods-receiving slots: warehouse check-in and queue
    ...INBOUND_OUTBOUND_ROUTES,

    // POS till confirmation for IT (linked from HUG Inhouse)
    ...POS_TERMINAL_ROUTES,

    // POS tender settle modes (CardInfo.settleMode), same hand-over
    ...POS_CARD_INFO_ROUTES,

    // DrugPOS pilot branches: open problems by day (read only), same hand-over
    ...POS_MONITOR_ROUTES,

    // Fallback routes
    {
        path: "notfound",
        component: NotfoundComponent
    },
    // {
    //     path: "",
    //     pathMatch: "full",
    //     component: SearchPageComponent
    // },
    {
        path: "**",
        component: NotfoundComponent
    }
];
