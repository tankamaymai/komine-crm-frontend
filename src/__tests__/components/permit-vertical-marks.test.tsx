import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import { ENVELOPE_BASE_PAGES } from '@komine/types';

import { PermitLivePreview } from '@/components/permit-live-preview';

jest.mock('@/lib/permit-text-measure', () => ({
  measureTextPt: (text: string, fontSizePt: number) => Array.from(text).length * fontSizePt,
  useFontsReadyVersion: () => 1,
  permitPrintFont: { className: 'font-print', style: { fontFamily: 'Noto Sans JP' } },
}));

/** PDF（裏側）が、縦書きで90度回して刷る記号。刷り上がりと画面をそろえる */
const ROTATED_IN_VERTICAL = '-‐‑‒–—−－ｰ─━﹘﹣()[]{}=＝~';

const root = process.cwd();

/** globals.css の縦書き記号用の @font-face を読む */
function verticalMarkFaces() {
  const css = readFileSync(path.join(root, 'src/app/globals.css'), 'utf8');
  return Array.from(css.matchAll(/@font-face\s*\{([^}]*)\}/g))
    .map((m) => m[1] as string)
    .filter((body) => body.includes('KomineVerticalMarks'));
}

function codePoints(body: string): number[] {
  const range = /unicode-range:\s*([^;]+);/.exec(body)?.[1] ?? '';
  return range.split(',').flatMap((part) => {
    const [from, to] = part.trim().replace('U+', '').split('-');
    const start = parseInt(from as string, 16);
    const end = parseInt(to ?? (from as string), 16);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });
}

describe('縦書きプレビューの記号の向き', () => {
  it('縦書きの欄は、記号用の書体を先に使う', () => {
    render(
      <PermitLivePreview
        pages={ENVELOPE_BASE_PAGES}
        templateData={{ recipientAddress: '見本町1-2-3' }}
        onTemplateDataChange={jest.fn()}
      />
    );
    const family = screen.getByLabelText('宛先住所').style.fontFamily;
    expect(family.startsWith('KomineVerticalMarks') || family.startsWith("'KomineVerticalMarks'") || family.startsWith('"KomineVerticalMarks"')).toBe(true);
    expect(family).toContain('Noto Sans JP');
  });

  it('横書きの欄の書体は変えない', () => {
    render(<PermitLivePreview templateData={{}} onTemplateDataChange={jest.fn()} />);
    expect(screen.getByLabelText('本籍（1列目）').style.fontFamily).toBe('');
  });

  it('太さごとに、PDFで回して刷る記号ちょうどを受け持つ', () => {
    const faces = verticalMarkFaces();
    expect(faces.map((f) => /font-weight:\s*(\d+)/.exec(f)?.[1])).toEqual(['400', '700']);
    const expected = Array.from(ROTATED_IN_VERTICAL, (c) => c.codePointAt(0) as number).sort(
      (a, b) => a - b
    );
    for (const face of faces) {
      expect(codePoints(face).sort((a, b) => a - b)).toEqual(expected);
      const url = /url\('([^']+)'\)/.exec(face)?.[1] as string;
      expect(existsSync(path.join(root, 'public', url))).toBe(true);
    }
  });
});
