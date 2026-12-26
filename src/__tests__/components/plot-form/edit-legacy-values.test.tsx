/**
 * 編集画面で、触っていない古い値を理由に保存が止まらないことの確認。
 * 選択欄は本物を使う（置き換えると、開いただけで区画が空に戻る不具合を見つけられない）。
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import PlotForm from '@/components/plot-form';
import { plotDetailToFormData, plotFormDataToUpdateRequest } from '@/lib/validations/plot-form';
import type { PlotDetailResponse } from '@komine/types';
import { ContractRole, ContractStatus, PaymentStatus, PhysicalPlotStatus } from '@komine/types';

jest.mock('@/lib/toast', () => ({
  showWarning: jest.fn(),
  showSuccess: jest.fn(),
  showError: jest.fn(),
}));

jest.mock('@/hooks', () => {
  const masters = {
    calcTypes: [],
    taxTypes: [],
    billingTypes: [],
    paymentMethods: [],
    relationships: [],
    contractors: [],
    validityPeriods: [],
    sectionNames: [
      { id: 1, code: '1', name: '凛A', period: '第1期', isActive: true },
      { id: 2, code: '2', name: '吉相', period: '第2期', isActive: true },
    ],
    isLoading: false,
  };
  return { useMasters: () => masters };
});

function makeRole(role: ContractRole, id: string, customer: Record<string, unknown> = {}) {
  return {
    id: `role-${id}`,
    role,
    roleStartDate: null,
    roleEndDate: null,
    notes: null,
    customer: {
      id,
      name: '見本 太郎',
      nameKana: 'ミホン タロウ',
      gender: null,
      birthDate: null,
      phoneNumber: '09012345678',
      faxNumber: null,
      email: null,
      postalCode: '1234567',
      address: '見本市1-1',
      addressLine2: null,
      registeredPostalCode: null,
      registeredAddress: null,
      bankName: null,
      branchName: null,
      accountType: null,
      accountNumber: null,
      accountHolder: null,
      staffId: null,
      legacyDankaCd: null,
      notes: null,
      workInfo: null,
      ...customer,
    },
  };
}

function makeDetail({
  areaName = '凛A',
  contractor = {},
  applicant,
}: {
  areaName?: string;
  contractor?: Record<string, unknown>;
  applicant?: Record<string, unknown>;
} = {}): PlotDetailResponse {
  return {
    id: 'plot-1',
    contractAreaSqm: 3.6,
    locationDescription: null,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-06-01T00:00:00Z',
    physicalPlot: {
      id: 'pp-1',
      plotNumber: 'A-001',
      areaName,
      areaSqm: 3.6,
      status: PhysicalPlotStatus.SoldOut,
      mapId: null,
      notes: null,
    },
    contractDate: '2024-01-15',
    price: 500000,
    uncollectedAmount: 0,
    contractStatus: ContractStatus.Active,
    paymentStatus: PaymentStatus.Paid,
    buriedPersons: [],
    familyContacts: [],
    constructionInfos: [],
    roles: [
      makeRole(ContractRole.Contractor, 'cust-1', contractor),
      ...(applicant
        ? [makeRole(ContractRole.Applicant, 'cust-2', { phoneNumber: '0312345678', ...applicant })]
        : []),
    ],
  } as unknown as PlotDetailResponse;
}

async function openForm(detail: PlotDetailResponse) {
  const onSave = jest.fn();
  render(<PlotForm plotDetail={detail} onSave={onSave} onCancel={jest.fn()} />);
  // 選択欄の部品は、画面が出た直後に自分から変更を知らせてくることがある
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return onSave;
}

async function changePhone(user: ReturnType<typeof userEvent.setup>) {
  const phone = screen.getByDisplayValue('09012345678');
  await user.clear(phone);
  await user.type(phone, '08011112222');
}

describe('編集画面: 電話番号だけ直して保存する', () => {
  it.each([
    ['区画が入っている契約', makeDetail()],
    ['区画が移行データの内部コードの契約', makeDetail({ areaName: '1-29' })],
    ['区画が空の契約', makeDetail({ areaName: '' })],
    [
      '申込者と契約者のカナ・郵便番号・住所が今のルールに合わない契約',
      makeDetail({
        contractor: { nameKana: 'みほん', postalCode: '', address: '' },
        applicant: { name: '見本 花子', nameKana: 'ﾐﾎﾝ ﾊﾅｺ' },
      }),
    ],
  ])('%s でも保存でき、送るのは電話番号だけ', async (_name, detail) => {
    const user = userEvent.setup();
    const onSave = await openForm(detail);

    await changePhone(user);
    await user.click(screen.getByRole('button', { name: '更新' }));
    await user.click(await screen.findByRole('button', { name: '確認して更新' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0][0];
    expect(saved.physicalPlot.areaName).toBe(detail.physicalPlot.areaName);
    expect(
      JSON.parse(JSON.stringify(plotFormDataToUpdateRequest(saved, plotDetailToFormData(detail))))
    ).toEqual({ customer: { phoneNumber: '08011112222' } });
  });
});

describe('編集画面: 書き換えた値は確かめる', () => {
  it('申込者のカナをひらがなに書き換えると、タブ名と日本語の項目名で知らせる', async () => {
    const user = userEvent.setup();
    const onSave = await openForm(
      makeDetail({ applicant: { name: '見本 花子', nameKana: 'ミホン ハナコ' } })
    );

    const kana = screen.getByDisplayValue('ミホン ハナコ');
    await user.clear(kana);
    await user.type(kana, 'みほん');
    await user.click(screen.getByRole('button', { name: '更新' }));

    expect(
      await screen.findByText('[基本情報①] 申込者 氏名カナ: 氏名カナはカタカナで入力してください')
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('編集画面: 必須の印', () => {
  const hasMark = (label: string) =>
    screen.getAllByText(label, { selector: 'label' })[0].textContent?.includes('*');

  it.each(['区画', '郵便番号', '住所'])('もともと空の「%s」には付けない', async (label) => {
    await openForm(makeDetail({ areaName: '', contractor: { postalCode: '', address: '' } }));
    expect(hasMark(label)).toBe(false);
  });

  it.each(['区画', '郵便番号', '住所'])('入っている「%s」には付ける', async (label) => {
    await openForm(makeDetail());
    expect(hasMark(label)).toBe(true);
  });
});
