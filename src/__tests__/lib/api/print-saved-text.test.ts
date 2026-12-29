import { printSavedPermitText } from '@/lib/api/documents';

jest.mock('@/lib/api/client', () => ({
  ...jest.requireActual('@/lib/api/client'),
  shouldUseMockData: () => true,
}));

describe('保存済みの書類を文字だけ印刷する窓', () => {
  it('許可証にも封筒にも使うので、題名に「台紙」と出さない', async () => {
    const printDocument = document.implementation.createHTMLDocument('');
    const printWindow = {
      document: printDocument,
      location: { href: '' },
      closed: false,
      addEventListener: jest.fn(),
      focus: jest.fn(),
      print: jest.fn(),
      close: jest.fn(),
    };
    jest.spyOn(window, 'open').mockReturnValue(printWindow as unknown as Window);

    await printSavedPermitText('存在しない書類');

    expect(printDocument.title).toBe('文字だけ印刷');
    expect(printWindow.close).toHaveBeenCalled();
  });
});
