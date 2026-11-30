import { BillingCategory, BillingRecordStatus, type Billing, type Payment } from '@komine/types';
import { billingSheetRows, paymentSheetRows } from '@/lib/billing-lists-excel';

const billing = {
  id: 'b-1',
  category: BillingCategory.ManagementFee,
  amount: 10000,
  paidAmount: 3000,
  billingDate: '2026-04-01',
  status: BillingRecordStatus.PartialPaid,
  customer: { id: 'c-1', name: '田中花子', nameKana: 'タナカハナコ' },
} as Billing;

describe('墓の請求と入金のエクセル行', () => {
  it('請求は種類・顧客・金額・入金済・請求日・状態', () => {
    expect(billingSheetRows([billing])).toEqual([[
      '管理料',
      '田中花子',
      10000,
      3000,
      '2026/04/01',
      '一部入金',
    ]]);
  });

  it('入金日がある行は、その日と紐付いた請求の種類を出す', () => {
    const payment = {
      paymentDate: '2026-05-02',
      scheduledDate: '2026-05-01',
      paymentAmount: 3000,
      feeType: 'legacy-fee-20230002',
      staffInCharge: '佐藤',
      customer: { id: 'c-1', name: '田中花子', nameKana: '' },
      billing: { id: 'b-1', category: BillingCategory.ManagementFee, amount: 10000, billingDate: null, status: BillingRecordStatus.PartialPaid },
    } as Payment;
    expect(paymentSheetRows([payment])).toEqual([[
      '2026/05/02',
      3000,
      '請求紐付 (管理料)',
      '田中花子',
      '管理料',
      '佐藤',
    ]]);
  });

  it('入金日が無く予定日だけのときは予定と書き、請求が無いときは孤児入金', () => {
    const payment = {
      paymentDate: null,
      scheduledDate: '2026-12-01',
      paymentAmount: 0,
      feeType: null,
      staffInCharge: null,
      customer: null,
      billing: null,
    } as Payment;
    expect(paymentSheetRows([payment])).toEqual([[
      '2026/12/01 予定',
      0,
      '孤児入金',
      '',
      '-',
      '',
    ]]);
  });
});
