import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { PlotDetailResponse } from '@komine/types';

import { DocumentForm } from '@/components/document-form';

/**
 * 「PDF生成・ダウンロード」で作った書類も、その人の履歴に残す。
 * 作り直しても、続けて保存しても、書類は1つのまま。
 */

const createMock = jest.fn();
const updateMock = jest.fn();
const generateMock = jest.fn();

jest.mock('@/hooks/useDocuments', () => {
  const actual = jest.requireActual('@/hooks/useDocuments');
  return {
    ...actual,
    useDocumentDetail: () => ({ data: null, isLoading: false, error: null, refresh: jest.fn() }),
    useDocumentMutations: () => ({
      create: createMock,
      update: updateMock,
      generate: generateMock,
      isLoading: false,
      error: null,
    }),
  };
});

jest.mock('@/lib/api/documents', () => ({
  ...jest.requireActual('@/lib/api/documents'),
  downloadPdfFromBase64: jest.fn(),
}));

jest.mock('@/lib/permit-text-measure', () => ({
  measureTextPt: () => 0,
  useFontsReadyVersion: () => 1,
  permitPrintFont: { className: 'font-print', style: { fontFamily: 'Noto Sans JP' } },
}));

const plot = (id: string, customerId: string, name: string) =>
  ({
    id,
    physicalPlot: { areaName: '見本区', plotNumber: '1', displayNumber: '1', areaSqm: 1 },
    roles: [{ role: 'contractor', customer: { id: customerId, name, address: '見本市1-1' } }],
    uncollectedAmount: 0,
  }) as unknown as PlotDetailResponse;

const plotA = plot('plot-a', 'cust-a', '見本 一郎');

const form = (props: Partial<React.ComponentProps<typeof DocumentForm>> = {}) => (
  <DocumentForm templateId="invoice" onBack={jest.fn()} onSaved={jest.fn()} {...props} />
);

const clickPdf = () =>
  fireEvent.click(screen.getByRole('button', { name: 'PDF生成・ダウンロード' }));

beforeEach(() => {
  jest.clearAllMocks();
  createMock.mockResolvedValue({ id: 'doc-created' });
  updateMock.mockResolvedValue({ id: 'doc-1' });
  generateMock.mockResolvedValue({ documentId: 'doc-1', pdf: 'JVBERi0=', fileSize: 8 });
});

describe('PDF生成・ダウンロード', () => {
  it('区画と契約者を付けて送る', async () => {
    render(form({ plotDetail: plotA }));
    clickPdf();

    await waitFor(() => expect(generateMock).toHaveBeenCalled());
    expect(generateMock.mock.calls[0]![0]).toMatchObject({
      contractPlotId: 'plot-a',
      customerId: 'cust-a',
    });
  });

  it('2回目は同じ書類を作り直す', async () => {
    render(form({ plotDetail: plotA }));
    clickPdf();
    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'PDF生成・ダウンロード' })).toBeEnabled()
    );
    clickPdf();

    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(2));
    expect(generateMock.mock.calls[0]![0].documentId).toBeUndefined();
    expect(generateMock.mock.calls[1]![0].documentId).toBe('doc-1');
  });

  it('PDFを作った後に保存しても、書類を増やさず「生成済み」を下書きに戻さない', async () => {
    render(form({ plotDetail: plotA }));
    clickPdf();
    await waitFor(() => expect(generateMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'PDF生成・ダウンロード' })).toBeEnabled()
    );
    fireEvent.click(screen.getAllByRole('button', { name: '書類を保存' })[0]!);

    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0]![0]).toBe('doc-1');
    expect(updateMock.mock.calls[0]![1].status).toBeUndefined();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('PDFを作った後で相手を選んだら、その人の書類として新しく作る', async () => {
    const { rerender } = render(form());
    clickPdf();
    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(1));
    rerender(form({ plotDetail: plotA }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'PDF生成・ダウンロード' })).toBeEnabled()
    );
    clickPdf();

    await waitFor(() => expect(generateMock).toHaveBeenCalledTimes(2));
    expect(generateMock.mock.calls[1]![0]).toMatchObject({
      documentId: undefined,
      contractPlotId: 'plot-a',
      customerId: 'cust-a',
    });
  });
});

describe('入力した後で相手を選ぶ', () => {
  it('宛名は入り、はがきの本文は消えない', async () => {
    const { rerender } = render(form({ templateId: 'postcard' }));
    fireEvent.click(screen.getByRole('button', { name: '裏（文章）' }));
    fireEvent.change(screen.getByLabelText('文章'), { target: { value: '見本の本文' } });
    rerender(form({ templateId: 'postcard', plotDetail: plotA }));
    clickPdf();

    await waitFor(() => expect(generateMock).toHaveBeenCalled());
    const data = generateMock.mock.calls[0]![0].templateData;
    expect(data.recipientName).toBe('見本 一郎');
    expect(data.message).toBe('見本の本文');
  });

  it('保存した形から作る時は、書類名に形の名前と相手の名前を入れる', async () => {
    const savedFreeform = { id: 'f1', name: 'お礼の手紙', blocks: [] } as unknown as NonNullable<
      React.ComponentProps<typeof DocumentForm>['savedFreeform']
    >;
    const { rerender } = render(form({ templateId: 'other', savedFreeform }));
    rerender(form({ templateId: 'other', savedFreeform, plotDetail: plotA }));

    expect(await screen.findByDisplayValue(/^お礼の手紙_見本 一郎_/)).toBeInTheDocument();
  });
});
