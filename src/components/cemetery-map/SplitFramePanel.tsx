'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCemeteryFrame } from '@/hooks/useCemeteryFrame';
import type { CemeteryMapSaver } from '@/hooks/useCemeteryMapSave';
import { splitFrame } from '@/lib/api/cemetery-map';
import { frameText, plotNumberText } from '@/lib/cemetery-map/naming';
import { partName, splitParts, suggestSplit, type SplitDraft } from '@/lib/cemetery-map/split';
import type { MapPoint } from '@/lib/cemetery-map/types';
import { CemeteryMapPanel } from './CemeteryMapPanel';
import { CemeteryMapSaveError } from './CemeteryMapSaveError';

const COUNTS = [2, 3, 4];
const AXES = [
  { axis: 'width', label: '左右に分ける' },
  { axis: 'height', label: '上下に分ける' },
] as const;

function Choices<T>({
  title,
  choices,
  value,
  onPick,
}: {
  title: string;
  choices: { value: T; label: string }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-1 text-hai">{title}</p>
      <div className="flex gap-2">
        {choices.map((choice) => (
          <Button
            key={choice.label}
            size="sm"
            variant={choice.value === value ? 'matsu' : 'outline'}
            className="min-h-[44px] flex-1 md:min-h-0"
            aria-pressed={choice.value === value}
            onClick={() => onPick(choice.value)}
          >
            {choice.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

interface SplitFramePanelProps {
  frameId: string;
  /** 分ける前の枠の形 */
  corners: MapPoint[];
  draft: SplitDraft;
  version: string;
  saver: CemeteryMapSaver;
  onChange: (draft: SplitDraft) => void;
  onReread: () => void;
  onBack: () => void;
}

/** 1つの枠を2〜4つに分ける欄 */
export function SplitFramePanel({
  frameId,
  corners,
  draft,
  version,
  saver,
  onChange,
  onReread,
  onBack,
}: SplitFramePanelProps) {
  const id = useId();
  const { detail, isFresh, hasFailed, retry } = useCemeteryFrame(frameId, version);
  const { axis, labels, partOf } = draft;
  const hasUndecided = detail?.plots.some((plot) => partOf[plot.id] == null) ?? true;

  const save = () => {
    if (!detail) return;
    saver.save(
      () =>
        splitFrame(frameId, {
          updatedAt: detail.updatedAt,
          parts: splitParts(corners, draft).map((part, index) => ({
            corners: part.corners,
            label: part.label || null,
            physicalPlotIds: detail.plots
              .filter((plot) => partOf[plot.id] === index)
              .map((plot) => plot.id),
          })),
        }),
      `${frameText(detail)}の枠を${labels.length}つに分けました`
    );
  };

  return (
    <CemeteryMapPanel
      label="区画を分ける"
      onClose={onBack}
      heading={
        <>
          <p className="text-xs text-hai">区画を分ける</p>
          {detail && (
            <h2 className="break-words font-mincho text-lg text-sumi">{frameText(detail)}</h2>
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm text-sumi">
        <CemeteryMapSaveError error={saver.error} onReread={onReread} />
        {!detail && !hasFailed && <p className="text-hai">読み込み中…</p>}
        {hasFailed && (
          <div className="space-y-3 text-beni">
            <p>区画の内容を読み込めませんでした</p>
            <Button size="sm" variant="outline" onClick={retry}>
              もう一度
            </Button>
          </div>
        )}
        {detail && (
          <>
            <Choices
              title="いくつに分けますか"
              choices={COUNTS.map((count) => ({ value: count, label: `${count}つ` }))}
              value={labels.length}
              onPick={(count) => onChange({ axis, ...suggestSplit(detail, count) })}
            />
            <Choices
              title="分ける向き"
              choices={AXES.map((item) => ({ value: item.axis, label: item.label }))}
              value={axis}
              onPick={(next) => onChange({ ...draft, axis: next })}
            />
            <div className="space-y-2">
              <p className="text-hai">分けた枠に書く番号</p>
              {labels.map((label, index) => (
                <div key={index} className="grid grid-cols-[6rem_1fr] items-center gap-2">
                  <span aria-hidden="true">{partName(axis, index)}</span>
                  <Input
                    aria-label={`${partName(axis, index)}の番号`}
                    value={label}
                    maxLength={200}
                    onChange={(event) =>
                      onChange({
                        ...draft,
                        labels: labels.map((old, i) => (i === index ? event.target.value : old)),
                      })
                    }
                  />
                </div>
              ))}
            </div>
            {detail.plots.length > 0 && (
              <div className="space-y-2">
                <p className="text-hai">今つながっている区画の行き先</p>
                {detail.plots.map((plot) => (
                  <div key={plot.id}>
                    <label htmlFor={`${id}-${plot.id}`} className="mb-1 block break-words">
                      {plotNumberText(plot)}の行き先
                    </label>
                    {plot.contractorName && (
                      <p className="mb-1 break-words text-xs text-hai">{plot.contractorName} 様</p>
                    )}
                    <select
                      id={`${id}-${plot.id}`}
                      value={partOf[plot.id] ?? ''}
                      onChange={(event) =>
                        onChange({
                          ...draft,
                          partOf: {
                            ...partOf,
                            [plot.id]: event.target.value === '' ? null : Number(event.target.value),
                          },
                        })
                      }
                      className="min-h-[44px] w-full rounded-elegant border border-gin bg-white px-3 py-2"
                    >
                      <option value="">選んでください</option>
                      {labels.map((label, index) => (
                        <option key={index} value={index}>
                          {partName(axis, index)}（{frameText({ label: label.trim() })}）
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
            {hasUndecided && (
              <p className="text-hai">すべての区画の行き先を選ぶと、分けられます。</p>
            )}
          </>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={saver.isSaving} onClick={onBack}>
            戻る
          </Button>
          <Button
            size="sm"
            variant="matsu"
            className="flex-1"
            disabled={saver.isSaving || !isFresh || hasUndecided || corners.length !== 4}
            onClick={save}
          >
            この形に分ける
          </Button>
        </div>
      </div>
    </CemeteryMapPanel>
  );
}
