import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { PlotDetailResponse } from '@komine/types';

import { DocumentForm } from '@/components/document-form';
import tailwindConfig from '../../../tailwind.config';

/** 封筒の宛名・住所を、画面で動かしたり大きさを変えたりできること */

const createMock = jest.fn();
const generateMock = jest.fn();

jest.mock('@/hooks/useDocuments', () => {
  const actual = jest.requireActual('@/hooks/useDocuments');
  return {
    ...actual,
    useDocumentDetail: () => ({ data: null, isLoading: false, error: null, refresh: jest.fn() }),
    useDocumentMutations: () => ({
      create: createMock,
      update: jest.fn(),
      generate: generateMock,
      isLoading: false,
      error: null,
    }),
  };
});

const printPdfMock = jest.fn();
const successMock = jest.fn();

jest.mock('@/lib/api/documents', () => ({
  ...jest.requireActual('@/lib/api/documents'),
  printPdfFromBase64: (...args: unknown[]) => printPdfMock(...args),
}));

jest.mock('sonner', () => ({
  toast: { success: (...args: unknown[]) => successMock(...args), error: jest.fn() },
}));

jest.mock('@/lib/permit-text-measure', () => ({
  measureTextPt: () => 0,
  useFontsReadyVersion: () => 1,
  permitPrintFont: { className: 'font-print', style: { fontFamily: 'Noto Sans JP' } },
}));

const plotOf = (name: string) =>
  ({
    id: 'plot-1',
    physicalPlot: { areaName: 'A区', plotNumber: '1', displayNumber: '1', areaSqm: 1 },
    roles: [{ role: 'contractor', customer: { id: 'cust-1', name, address: '見本県見本市' } }],
  }) as unknown as PlotDetailResponse;

const renderForm = (templateId: 'envelope-letter' | 'envelope-base', name = '見本 太郎') =>
  render(
    <DocumentForm
      templateId={templateId}
      plotDetail={plotOf(name)}
      onBack={jest.fn()}
      onSaved={jest.fn()}
    />
  );

const nameInput = () => screen.getByLabelText('宛名の入力');
const setName = (value: string) => fireEvent.change(nameInput(), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByLabelText(name));
/** 封筒の絵の上に出ている宛名の欄 */
const previewName = () => {
  const el = document.querySelector<HTMLTextAreaElement>('textarea[data-field-id="recipientName"]')!;
  const box = el.parentElement as HTMLElement;
  return {
    el,
    left: parseFloat(box.style.left),
    top: parseFloat(box.style.top),
    fontSize: parseFloat(el.style.fontSize),
    letterSpacing: parseFloat(el.style.letterSpacing),
  };
};

describe('封筒の位置と大きさの調整', () => {
  beforeEach(() => {
    createMock.mockReset().mockResolvedValue({ id: 'doc-1' });
    generateMock.mockReset().mockResolvedValue(null);
  });

  it('下へ・右へを押すと、封筒の絵の上の宛名もその分だけ動く', () => {
    renderForm('envelope-base');
    setName('見本 太郎 様');
    const before = previewName();

    click('宛名を下へ');
    click('宛名を右へ');

    const after = previewName();
    expect(after.top).toBeGreaterThan(before.top);
    expect(after.left).toBeGreaterThan(before.left);
    expect(after.top - before.top).toBeCloseTo(after.left - before.left, 3);
    expect(screen.getByText('下へ 1mm')).toBeInTheDocument();
    expect(screen.getByText('右へ 1mm')).toBeInTheDocument();
  });

  it('小さくを押すと宛名が小さくなり、元に戻すで戻る', () => {
    renderForm('envelope-letter');
    setName('見本 太郎 様');
    const before = previewName();

    click('宛名を小さく');
    expect(previewName().fontSize).toBeCloseTo(before.fontSize * 0.95, 3);

    click('宛名の調整を元に戻す');
    expect(previewName().fontSize).toBeCloseTo(before.fontSize, 5);
  });

  it('調整した値が、保存とPDFの両方に送られる', async () => {
    renderForm('envelope-base');
    setName('見本 太郎 様');
    click('宛名を上へ');
    click('住所を小さく');

    fireEvent.click(screen.getAllByText('書類を保存')[0]!);
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    const expected = { envelopeNameDownMm: '-1', envelopeAddressSizePercent: '95' };
    expect(createMock.mock.calls[0]![0].templateData).toMatchObject(expected);

    fireEvent.click(screen.getAllByText('PDF生成・ダウンロード')[0]!);
    await waitFor(() => expect(generateMock).toHaveBeenCalled());
    expect(generateMock.mock.calls[0]![0].templateData).toMatchObject(expected);
  });

  it('長い宛名は自動で縮め、ロゴを避けたことを知らせる', () => {
    renderForm('envelope-base');
    setName('見本 太郎 様');
    expect(screen.queryByText(/ロゴに重ならないよう/)).not.toBeInTheDocument();

    setName('株式会社見本サービスセンター 様');
    expect(screen.getByText(/ロゴに重ならないよう/)).toHaveTextContent('宛名');
  });

  it('縮めても入りきらない長さなら、赤いお知らせを出す', () => {
    renderForm('envelope-base');
    setName('見'.repeat(40));
    expect(screen.getByRole('alert')).toHaveTextContent('宛名');
    expect(previewName().el).toHaveAttribute('data-overflow', 'true');
  });

  it('絵の上の縦書きの字の間は、刷るときの間と同じにする', () => {
    renderForm('envelope-base');
    setName('見本 太郎 様');
    const { fontSize, letterSpacing } = previewName();
    // 刷るときは 28pt の字を 40pt ずつ送る
    expect((fontSize + letterSpacing) / fontSize).toBeCloseTo(40 / 28, 5);
  });

  it.each(['見本 太郎 様', '株式会社見本サービスセンター 様'])(
    '絵の上の宛名「%s」は、刷るときと同じく列の真ん中に出る',
    (name) => {
      renderForm('envelope-base');
      setName(name);
      const { el } = previewName();
      const width = parseFloat((el.parentElement as HTMLElement).style.width);
      // 縦書きの1列目は、枠と余白（3px）の内側の右端から行の高さぶんの幅を取る
      const centerFromRight = 3 + parseFloat(el.style.lineHeight) / 2;
      expect(centerFromRight).toBeCloseTo(width / 2, 3);
    }
  );

  const setName2 = (value: string) =>
    fireEvent.change(screen.getByLabelText('宛名2行目の入力'), { target: { value } });
  const previewName2 = () =>
    document.querySelector<HTMLTextAreaElement>('textarea[data-field-id="recipientName2"]');

  it.each(['envelope-letter', 'envelope-base'] as const)(
    '%s: 2行目を入れると、絵の上の左の列に出る。消すと1行に戻る',
    (templateId) => {
      renderForm(templateId);
      setName('株式会社見本');
      expect(previewName2()).toBeNull();
      const oneLine = previewName();

      setName2('見本 太郎 様');
      const second = previewName2()!;
      expect(second.value).toBe('見本 太郎 様');
      const secondLeft = parseFloat((second.parentElement as HTMLElement).style.left);
      expect(secondLeft).toBeLessThan(previewName().left);

      setName2('');
      expect(previewName2()).toBeNull();
      expect(previewName().left).toBeCloseTo(oneLine.left, 5);
    }
  );

  it('2行目も、保存とPDFの両方に送られる', async () => {
    renderForm('envelope-base');
    setName('株式会社見本');
    setName2('見本 太郎 様');
    const expected = { recipientName: '株式会社見本', recipientName2: '見本 太郎 様' };

    fireEvent.click(screen.getAllByText('書類を保存')[0]!);
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0]![0].templateData).toMatchObject(expected);

    fireEvent.click(screen.getAllByText('PDF生成・ダウンロード')[0]!);
    await waitFor(() => expect(generateMock).toHaveBeenCalled());
    expect(generateMock.mock.calls[0]![0].templateData).toMatchObject(expected);
  });

  it('宛名と住所を打ち込む縦書きの欄は、記号を縦向きにする書体を使う', () => {
    renderForm('envelope-base');
    for (const label of [
      '宛名の入力',
      '宛名2行目の入力',
      '宛先住所の入力',
      '宛先住所2列目の入力',
    ]) {
      expect(screen.getByLabelText(label)).toHaveClass('font-mincho-vertical');
    }
    const families = tailwindConfig.theme?.extend?.fontFamily as Record<string, string[]>;
    expect(families['mincho-vertical']?.[0]).toBe('KomineVerticalMarks');
  });

  it('宛名の欄で改行しても、改行の記号は入らない', () => {
    renderForm('envelope-base');
    setName('見本\n太郎');
    expect(screen.getByLabelText('宛名の入力')).toHaveValue('見本太郎');
    fireEvent.change(previewName().el, { target: { value: '見本\n花子' } });
    expect(screen.getByLabelText('宛名の入力')).toHaveValue('見本花子');
  });

  it('許可証には調整の欄を出さない', () => {
    render(
      <DocumentForm templateId="permit" onBack={jest.fn()} onSaved={jest.fn()} />
    );
    expect(screen.queryByRole('button', { name: '宛名を下へ' })).not.toBeInTheDocument();
  });

  it.each([
    ['envelope-letter', false],
    ['envelope-base', true],
  ] as const)('%s: 封筒に文字だけ印刷できる', async (templateId, asksKaku2) => {
    const printWindow = { document: { title: '', body: { innerHTML: '' } }, close: jest.fn() };
    const open = jest.spyOn(window, 'open').mockReturnValue(printWindow as unknown as Window);
    generateMock.mockResolvedValue({ pdf: 'UERG', fileSize: 3 });
    renderForm(templateId);
    setName('見本 太郎 様');

    fireEvent.click(screen.getByRole('button', { name: '封筒に文字だけ印刷' }));

    await waitFor(() => expect(printPdfMock).toHaveBeenCalledWith('UERG', printWindow));
    expect(generateMock.mock.calls[0]![0]).toMatchObject({
      templateType: templateId,
      textOnly: true,
    });
    const message = successMock.mock.calls.at(-1)![0] as string;
    expect(message.includes('角形2号')).toBe(asksKaku2);
    open.mockRestore();
  });
});
