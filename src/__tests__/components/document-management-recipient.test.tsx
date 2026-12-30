import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { DocumentManagement } from '@/components/document-management';

/** 「書類管理」から作る書類に、だれの書類かを付ける */

const getPlots = jest.fn();
const getPlotById = jest.fn();
jest.mock('@/lib/api/plots', () => ({
  ...jest.requireActual('@/lib/api/plots'),
  getPlots: (...a: unknown[]) => getPlots(...a),
  getPlotById: (...a: unknown[]) => getPlotById(...a),
}));

jest.mock('@/hooks/useDocuments', () => ({
  useDocumentMutations: () => ({
    remove: jest.fn(),
    download: jest.fn(),
    downloadFile: jest.fn(),
    isLoading: false,
  }),
}));

jest.mock('@/components/page-header', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

jest.mock('@/components/document-template-gallery', () => ({
  DocumentTemplateGallery: ({ onSelectTemplate }: { onSelectTemplate: (id: string) => void }) => (
    <button type="button" onClick={() => onSelectTemplate('invoice')}>
      お知らせを作る
    </button>
  ),
}));

let formProps: Record<string, unknown> = {};
jest.mock('@/components/document-form', () => ({
  DocumentForm: (props: Record<string, unknown> & { onBack: () => void }) => {
    formProps = props;
    return (
      <button type="button" onClick={props.onBack}>
        戻る
      </button>
    );
  },
}));

const PLOT = {
  id: 'plot-a',
  physicalPlot: { areaName: '見本区', plotNumber: 'legacy-1', displayNumber: 'A-1', areaSqm: 1 },
  roles: [{ role: 'contractor', customer: { id: 'cust-a', name: '見本 一郎' } }],
};

beforeEach(() => {
  jest.clearAllMocks();
  formProps = {};
  getPlots.mockResolvedValue({
    success: true,
    data: {
      items: [
        {
          id: 'plot-a',
          areaName: '見本区',
          plotNumber: 'legacy-1',
          displayNumber: 'A-1',
          customerName: '見本 一郎',
          customerNameKana: 'ミホン イチロウ',
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    },
  });
  getPlotById.mockResolvedValue({ success: true, data: PLOT });
});

const pick = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText('名前か区画番号'), '見本');
  await user.click(screen.getByRole('button', { name: '探す' }));
  await user.click(await screen.findByRole('button', { name: /A-1.*見本 一郎/ }));
};

describe('書類管理から相手を選ぶ', () => {
  it('先に相手を選んでから書類を開くと、その人の情報を渡す', async () => {
    const user = userEvent.setup();
    render(<DocumentManagement />);
    await pick(user);
    expect(getPlots).toHaveBeenCalledWith(expect.objectContaining({ search: '見本' }));
    expect(await screen.findByText(/見本 一郎 様の書類として残します/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'お知らせを作る' }));

    expect(formProps).toMatchObject({
      contractPlotId: 'plot-a',
      customerId: 'cust-a',
      plotDetail: PLOT,
    });
  });

  it('書類を開いた後でも選べて、選んだ後は作成中に差し替えられない', async () => {
    const user = userEvent.setup();
    render(<DocumentManagement />);
    await user.click(screen.getByRole('button', { name: 'お知らせを作る' }));
    expect(screen.getByText(/だれの履歴にも残りません/)).toBeInTheDocument();
    expect(formProps.contractPlotId).toBeUndefined();

    await pick(user);

    await waitFor(() => expect(formProps.contractPlotId).toBe('plot-a'));
    expect(screen.queryByRole('button', { name: '選び直す' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '戻る' }));
    await user.click(screen.getByRole('button', { name: '選び直す' }));
    expect(screen.getByLabelText('名前か区画番号')).toBeInTheDocument();
  });

  it('見つからない時は、そう伝える', async () => {
    const user = userEvent.setup();
    getPlots.mockResolvedValue({
      success: true,
      data: { items: [], total: 0, page: 1, limit: 10, totalPages: 0 },
    });
    render(<DocumentManagement />);
    await user.type(screen.getByLabelText('名前か区画番号'), 'なし{Enter}');

    expect(await screen.findByText(/見つかりませんでした/)).toBeInTheDocument();
  });

  it('多すぎて全員を出せない時は、絞り込むよう伝える', async () => {
    const user = userEvent.setup();
    const res = await getPlots();
    getPlots.mockResolvedValue({ ...res, data: { ...res.data, total: 57 } });
    render(<DocumentManagement />);
    await user.type(screen.getByLabelText('名前か区画番号'), '見本{Enter}');

    expect(await screen.findByText(/57件/)).toBeInTheDocument();
  });

  it('区画のページから開いた時は、相手を選ぶ欄を出さない', () => {
    render(<DocumentManagement contractPlotId="plot-z" customerId="cust-z" customerName="見本" />);
    expect(screen.queryByLabelText('名前か区画番号')).not.toBeInTheDocument();
  });
});
