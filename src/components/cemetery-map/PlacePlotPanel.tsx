'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCemeteryFrame } from '@/hooks/useCemeteryFrame';
import type { CemeteryMapSaver } from '@/hooks/useCemeteryMapSave';
import { setFramePlots } from '@/lib/api/cemetery-map';
import type { PlacingPlot } from '@/lib/cemetery-map/edit';
import { areaText, frameText, plotNumberText } from '@/lib/cemetery-map/naming';
import type { CemeteryFrameDetail, CemeteryMapFrame } from '@/lib/cemetery-map/types';
import { CemeteryMapPanel } from './CemeteryMapPanel';
import { CemeteryMapSaveError } from './CemeteryMapSaveError';

interface PlacePlotPanelProps {
  plot: PlacingPlot;
  /** 地図で選んだ枠 */
  frameId: string | null;
  candidates: CemeteryMapFrame[];
  version: string;
  saver: CemeteryMapSaver;
  onPickFrame: (frameId: string) => void;
  /** 選んだ枠の隣に、新しい枠を足す */
  onAddFrame: (beside: CemeteryFrameDetail, keepOthers: boolean) => void;
  onReread: () => void;
  onClose: () => void;
}

/** 区画の場所を、地図の枠を押して決める欄 */
export function PlacePlotPanel({
  plot,
  frameId,
  candidates,
  version,
  saver,
  onPickFrame,
  onAddFrame,
  onReread,
  onClose,
}: PlacePlotPanelProps) {
  const { detail, isFresh, hasFailed, retry } = useCemeteryFrame(frameId, version);
  const [keepsOthers, setKeepsOthers] = useState(false);

  const name = plotNumberText(plot);
  const isHere = detail?.plots.some((item) => item.id === plot.physicalPlotId) ?? false;
  const others = detail?.plots.filter((item) => item.id !== plot.physicalPlotId) ?? [];
  const isDisabled = saver.isSaving || !isFresh;

  const place = (physicalPlotIds: string[]) => {
    if (!detail) return;
    saver.save(
      () =>
        setFramePlots(detail.id, {
          updatedAt: detail.updatedAt,
          physicalPlotIds,
          ...(keepsOthers && !isHere ? { keepOthers: true } : {}),
        }),
      `${name}の場所を決めました`
    );
  };

  return (
    <CemeteryMapPanel
      label="場所を決める"
      onClose={onClose}
      heading={
        <>
          <p className="text-xs text-hai">場所を決める・{areaText(plot.areaName)}</p>
          <h2 className="break-words font-mincho text-lg text-sumi">{name}</h2>
          {plot.contractorName && (
            <p className="break-words text-sm text-sumi">{plot.contractorName} 様</p>
          )}
        </>
      }
    >
      <div className="space-y-3 text-sm text-sumi">
        <CemeteryMapSaveError error={saver.error} onReread={onReread} />
        {!frameId && <p>地図で、この区画の枠を押してください。</p>}
        {candidates.length > 0 && (
          <div>
            <p className="mb-1 text-hai">番号が近い枠（地図の点線）</p>
            <div className="flex flex-wrap gap-2">
              {candidates.map((frame) => (
                <Button
                  key={frame.id}
                  size="sm"
                  variant="outline"
                  aria-pressed={frame.id === frameId}
                  onClick={() => onPickFrame(frame.id)}
                >
                  {frameText(frame)}の枠
                </Button>
              ))}
            </div>
          </div>
        )}
        {frameId && hasFailed && (
          <div role="alert" className="space-y-2 text-beni">
            <p>選んだ枠の内容を読み込めませんでした</p>
            <Button size="sm" variant="outline" onClick={retry}>
              もう一度
            </Button>
          </div>
        )}
        {frameId && !detail && !hasFailed && <p className="text-hai">枠の内容を読み込み中…</p>}
        {detail && (
          <div className="space-y-3 rounded-elegant border border-gin bg-shiro p-3">
            <p>
              <span className="text-hai">選んだ枠: </span>
              {detail.sectionTitle}
              {detail.kind === 'grave' && ` ${frameText(detail)}`}
            </p>
            {isHere && (
              <>
                <p>今は、この枠が{name}の場所です。違う時は、正しい枠を地図で押してください。</p>
                <Button
                  variant="matsu"
                  size="sm"
                  className="w-full"
                  disabled={isDisabled}
                  onClick={() => place(detail.plots.map((item) => item.id))}
                >
                  この場所で合っている
                </Button>
              </>
            )}
            {!isHere && plot.isPlaced && (
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-matsu"
                  checked={keepsOthers}
                  onChange={(event) => setKeepsOthers(event.target.checked)}
                />
                今の場所も残す（2つの枠にまたがるお墓の時だけ）
              </label>
            )}
            {!isHere && others.length === 0 && (
              <Button
                variant="matsu"
                size="sm"
                className="w-full"
                disabled={isDisabled}
                onClick={() => place([plot.physicalPlotId])}
              >
                ここに決める
              </Button>
            )}
            {!isHere && others.length > 0 && (
              <>
                <p>この枠には、もう区画がつながっています。</p>
                <ul className="list-disc pl-5">
                  {others.slice(0, 5).map((item) => (
                    <li key={item.id} className="break-words">
                      {plotNumberText(item)}
                      {item.contractorName && `（${item.contractorName} 様）`}
                    </li>
                  ))}
                  {others.length > 5 && <li>ほか{others.length - 5}件</li>}
                </ul>
                <Button
                  variant="matsu"
                  size="sm"
                  className="w-full"
                  disabled={isDisabled}
                  onClick={() => place([...others.map((item) => item.id), plot.physicalPlotId])}
                >
                  いっしょにつなぐ
                </Button>
                {detail.kind === 'grave' && (
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={isDisabled}
                      onClick={() => place([plot.physicalPlotId])}
                    >
                      入れ替える
                    </Button>
                    <p className="mt-1 text-xs text-hai">
                      入れ替えると、今の区画はこの枠から外れます。契約は変わりません。
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <div className="border-t border-gin pt-3">
          <p className="text-hai">
            地図に枠が無い時は、すぐ近くの枠を押してから「隣に枠を足す」を押してください。
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2 w-full"
            disabled={isDisabled || detail?.kind !== 'grave'}
            onClick={() => detail && onAddFrame(detail, keepsOthers)}
          >
            隣に枠を足す
          </Button>
        </div>
      </div>
    </CemeteryMapPanel>
  );
}
