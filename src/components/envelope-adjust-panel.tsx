'use client';

/**
 * 封筒の宛名・住所の「大きさ・上下・左右」を変える欄。
 * 値は書類のデータに文字として入り、プレビューとPDFの両方に効く。
 */

import { RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  ENVELOPE_ADJUST_KEYS,
  ENVELOPE_ADJUST_LIMITS,
  type EnvelopeLayout,
} from '@/lib/envelope-layout';

const GROUPS = [
  { id: 'name', label: '宛名' },
  { id: 'address', label: '住所' },
] as const;

const ROWS = [
  {
    kind: 'sizePercent',
    label: '大きさ',
    step: 5,
    minus: '小さく',
    plus: '大きく',
    format: (v: number) => `${v}%`,
  },
  {
    kind: 'downMm',
    label: '上下',
    step: 1,
    minus: '上へ',
    plus: '下へ',
    format: (v: number) => (v === 0 ? 'そのまま' : `${v < 0 ? '上へ' : '下へ'} ${Math.abs(v)}mm`),
  },
  {
    kind: 'rightMm',
    label: '左右',
    step: 1,
    minus: '左へ',
    plus: '右へ',
    format: (v: number) => (v === 0 ? 'そのまま' : `${v < 0 ? '左へ' : '右へ'} ${Math.abs(v)}mm`),
  },
] as const;

const FIELD_LABELS: Readonly<Record<string, string>> = {
  recipientName: '宛名',
  recipientName2: '宛名（2行目）',
  recipientAddress: '住所（右の列）',
  recipientAddress2: '住所（2列目）',
};

const labelsOf = (ids: readonly string[]) => ids.map((id) => FIELD_LABELS[id] ?? id).join('、');

interface EnvelopeAdjustPanelProps {
  templateData: Record<string, string>;
  onTemplateDataChange: (key: string, value: string) => void;
  layout: Pick<EnvelopeLayout, 'shrunkIds' | 'overflowIds'>;
  /** 台紙にロゴが刷ってある封筒（封筒大）か */
  hasLogo: boolean;
}

export function EnvelopeAdjustPanel({
  templateData,
  onTemplateDataChange,
  layout,
  hasLogo,
}: EnvelopeAdjustPanelProps) {
  return (
    <div className="space-y-3 border-t border-gin pt-4">
      <div>
        <h4 className="font-mincho text-sm font-semibold text-sumi">位置と大きさの調整</h4>
        <p className="mt-0.5 text-xs text-hai">
          動かすと、封筒の絵の上の文字も一緒に動きます。刷るときも同じ位置になります。
        </p>
      </div>

      {layout.overflowIds.length > 0 && (
        <p
          role="alert"
          className="rounded border border-beni-200 bg-beni-50 px-3 py-2 text-xs leading-relaxed text-beni-dark"
        >
          文字が多くて入りきりません：{labelsOf(layout.overflowIds)}。文字を減らすか、上へ動かしてください。
          {hasLogo && '左へ大きく動かして、ロゴの横に出す方法もあります。'}
        </p>
      )}
      {layout.shrunkIds.length > 0 && (
        <p
          role="status"
          className="rounded border border-ai-200 bg-ai-50 px-3 py-2 text-xs leading-relaxed text-ai-dark"
        >
          {hasLogo ? 'ロゴに重ならないよう' : '紙の下で切れないよう'}
          、字の間か大きさを自動で縮めています：{labelsOf(layout.shrunkIds)}
        </p>
      )}

      <div className="space-y-4">
        {GROUPS.map((group) => {
          const keys = ENVELOPE_ADJUST_KEYS[group.id];
          const changed = ROWS.some(({ kind }) => !!templateData[keys[kind]]);
          return (
            <fieldset key={group.id} className="min-w-0 rounded-md border border-gin p-3">
              <legend className="px-1 text-sm font-semibold text-sumi">{group.label}</legend>
              <div className="space-y-3">
                {ROWS.map((row) => {
                  const { min, max, initial } = ENVELOPE_ADJUST_LIMITS[row.kind];
                  const key = keys[row.kind];
                  const parsed = Number(templateData[key] || initial);
                  const value = Number.isFinite(parsed)
                    ? Math.min(Math.max(parsed, min), max)
                    : initial;
                  const set = (next: number) => {
                    const clamped = Math.min(Math.max(next, min), max);
                    onTemplateDataChange(key, clamped === initial ? '' : String(clamped));
                  };
                  return (
                    <div key={row.kind}>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-hai">{row.label}</span>
                        <span className="tabular-nums font-medium text-sumi">
                          {row.format(value)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0 px-2"
                          aria-label={`${group.label}を${row.minus}`}
                          disabled={value <= min}
                          onClick={() => set(value - row.step)}
                        >
                          {row.minus}
                        </Button>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={row.step}
                          value={value}
                          onChange={(e) => set(Number(e.target.value))}
                          aria-label={`${group.label}の${row.label}`}
                          aria-valuetext={row.format(value)}
                          className="min-w-0 flex-1 accent-matsu"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0 px-2"
                          aria-label={`${group.label}を${row.plus}`}
                          disabled={value >= max}
                          onClick={() => set(value + row.step)}
                        >
                          {row.plus}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  aria-label={`${group.label}の調整を元に戻す`}
                  disabled={!changed}
                  onClick={() => ROWS.forEach(({ kind }) => onTemplateDataChange(keys[kind], ''))}
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  元に戻す
                </Button>
              </div>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
