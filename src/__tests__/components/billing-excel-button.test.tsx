import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import type { Billing } from '@komine/types';
import BillingManagement from '@/components/billing/billing-management';

jest.mock('@/hooks', () => ({
  useHasPermission: () => true,
}));

const getBillings = jest.fn();
const getBillingSummary = jest.fn();
const downloadBillingExcel = jest.fn();

jest.mock('@/lib/api/billings', () => ({
  getBillings: (...args: unknown[]) => getBillings(...args),
  getBillingSummary: (...args: unknown[]) => getBillingSummary(...args),
  createBilling: jest.fn(),
  updateBilling: jest.fn(),
  deleteBilling: jest.fn(),
  deletePrepaidBilling: jest.fn(),
  BILLING_CATEGORY_LABELS: {
    usage_fee: '使用料',
    management_fee: '管理料',
    collective_fee: '合祀料金',
    construction_fee: '工事料金',
    gravestone_fee: '墓石代',
    other: 'その他',
  },
  BILLING_RECORD_STATUS_LABELS: {
    pending: '請求前',
    billed: '請求済',
    partial_paid: '一部入金',
    paid: '全額入金',
    overdue: '延滞',
    terminated: '解約済',
    written_off: '貸倒',
  },
}));

jest.mock('@/lib/billing-lists-excel', () => ({
  downloadBillingExcel: (...args: unknown[]) => downloadBillingExcel(...args),
}));

jest.mock('@/lib/toast', () => ({
  showSuccess: jest.fn(),
  showError: jest.fn(),
  showApiError: jest.fn(),
}));

jest.mock('@/components/billing/billing-form-dialog', () => ({ BillingFormDialog: () => null }));
jest.mock('@/components/billing/billing-detail-dialog', () => ({ BillingDetailDialog: () => null }));
jest.mock('@/components/billing/prepaid-billing-dialog', () => ({ PrepaidBillingDialog: () => null }));

function billing(id: string): Billing {
  return {
    id,
    contractPlotId: 'plot-1',
    customerId: 'cust-1',
    category: 'management_fee',
    amount: 1000,
    paidAmount: 0,
    status: 'billed',
    billingDate: '2026-04-01',
    customer: { id: 'cust-1', name: '山田', nameKana: '' },
  } as Billing;
}

beforeEach(() => {
  jest.clearAllMocks();
  downloadBillingExcel.mockResolvedValue(undefined);
  getBillingSummary.mockResolvedValue({
    success: true,
    data: { totalAmount: 1000, paidAmount: 0, unpaidAmount: 1000, overdueCount: 0 },
  });
});

describe('墓の請求をエクセルで落とす', () => {
  it('画面に出ていない次のページも、同じ条件で全部入れる', async () => {
    getBillings.mockImplementation(async (query: { page?: number }) => ({
      success: true,
      data: {
        items: [billing(query.page === 2 ? 'b-2' : 'b-1')],
        pagination: { page: query.page ?? 1, limit: 100, totalCount: 2, totalPages: 2 },
      },
    }));

    const user = userEvent.setup();
    render(<BillingManagement contractPlotId="plot-1" showHeader={false} />);

    const button = await screen.findByRole('button', { name: 'エクセルで落とす' });
    await user.click(button);

    await waitFor(() => {
      expect(downloadBillingExcel).toHaveBeenCalledWith([billing('b-1'), billing('b-2')]);
    });
    expect(getBillings).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      limit: 100,
      contractPlotId: 'plot-1',
    }));
    expect(getBillings).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 100 }));
  });

  it('1件も無いときはボタンを押せない', async () => {
    getBillings.mockResolvedValue({
      success: true,
      data: { items: [], pagination: { page: 1, limit: 50, totalCount: 0, totalPages: 0 } },
    });
    render(<BillingManagement contractPlotId="plot-1" showHeader={false} />);
    const button = await screen.findByRole('button', { name: 'エクセルで落とす' });
    expect(button).toBeDisabled();
  });
});
