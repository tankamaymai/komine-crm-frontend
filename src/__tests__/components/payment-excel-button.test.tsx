import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import type { Payment } from '@komine/types';
import PaymentManagement from '@/components/payment/payment-management';

const getPayments = jest.fn();
const downloadPaymentExcel = jest.fn();

jest.mock('@/lib/api/payments', () => ({
  getPayments: (...args: unknown[]) => getPayments(...args),
  createPayment: jest.fn(),
  updatePayment: jest.fn(),
  deletePayment: jest.fn(),
}));

jest.mock('@/lib/billing-lists-excel', () => ({
  downloadPaymentExcel: (...args: unknown[]) => downloadPaymentExcel(...args),
}));

jest.mock('@/lib/toast', () => ({
  showSuccess: jest.fn(),
  showError: jest.fn(),
  showApiError: jest.fn(),
}));

jest.mock('@/components/payment/payment-form-dialog', () => ({
  PaymentFormDialog: () => null,
}));

function payment(id: string): Payment {
  return {
    id,
    paymentDate: '2026-05-02',
    paymentAmount: 1000,
    billingId: 'b-1',
    customer: { id: 'c-1', name: '山田', nameKana: '' },
  } as Payment;
}

beforeEach(() => {
  jest.clearAllMocks();
  downloadPaymentExcel.mockResolvedValue(undefined);
});

describe('墓の入金をエクセルで落とす', () => {
  it('画面の次のページも、その墓の分だけ全部入れる', async () => {
    getPayments.mockImplementation(async (query: { page?: number }) => ({
      success: true,
      data: {
        items: [payment(query.page === 2 ? 'p-2' : 'p-1')],
        pagination: { page: query.page ?? 1, limit: 100, totalCount: 2, totalPages: 2 },
      },
    }));

    const user = userEvent.setup();
    render(<PaymentManagement contractPlotId="plot-1" showHeader={false} />);
    await user.click(await screen.findByRole('button', { name: 'エクセルで落とす' }));

    await waitFor(() => {
      expect(downloadPaymentExcel).toHaveBeenCalledWith([payment('p-1'), payment('p-2')]);
    });
    expect(getPayments).toHaveBeenCalledWith(expect.objectContaining({
      page: 2,
      limit: 100,
      contractPlotId: 'plot-1',
    }));
  });
});
