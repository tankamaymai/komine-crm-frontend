import { printSvg } from '@/lib/print-svg';

const svg = () => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', '0 0 210 297');
  element.textContent = '見本 <b>花子</b>';
  return element;
};
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('A4の1枚として新しい窓に書き、印刷を始める', () => {
  jest.useFakeTimers();
  const write = jest.fn();
  const print = jest.fn();
  jest.spyOn(window, 'open').mockReturnValue({
    document: { write, close: jest.fn() },
    focus: jest.fn(),
    print,
  } as unknown as Window);
  expect(printSvg(svg(), 'お墓 & 案内')).toBe(true);
  const html = write.mock.calls[0][0] as string;
  expect(html).toContain('size: A4 portrait');
  expect(html).toContain('<title>お墓 &amp; 案内</title>');
  expect(html).toContain('&lt;b&gt;花子');
  jest.runAllTimers();
  expect(print).toHaveBeenCalledTimes(1);
});

it('窓を開けない時は false を返す', () => {
  jest.spyOn(window, 'open').mockReturnValue(null);
  expect(printSvg(svg(), '')).toBe(false);
});
