'use client';

import { useEffect, useRef, useState } from 'react';
import { BaseDialog } from '@/components/shared/dialogs/BaseDialog';
import { Button } from '@/components/ui/button';
import { getPlotMap } from '@/lib/api/plot-map';
import { guidePlotMap, type GuidePlotMap } from '@/lib/cemetery-map/guide';
import type { CemeteryMap, CemeteryMapLocation } from '@/lib/cemetery-map/types';
import { formatDate } from '@/lib/format';
import { PLOT_MAPS } from '@/lib/plot-maps/catalog';
import { printSvg } from '@/lib/print-svg';
import { GraveGuideSheet } from './GraveGuideSheet';

/** 建物の中の並び。undefined = 読み込み中、null = 使えない */
function useInsideMap({ plotMapId, physicalPlotId }: CemeteryMapLocation) {
  const definition = plotMapId ? PLOT_MAPS[plotMapId] : undefined;
  const [inside, setInside] = useState<GuidePlotMap | null | undefined>(
    definition ? undefined : null
  );
  useEffect(() => {
    if (!definition) return;
    let isCurrent = true;
    void getPlotMap(definition.id)
      .catch(() => null)
      .then((response) => {
        if (!isCurrent) return;
        setInside(response?.success ? guidePlotMap(definition, response.data, physicalPlotId) : null);
      });
    return () => {
      isCurrent = false;
    };
  }, [definition, physicalPlotId]);
  return inside;
}

interface GraveGuideDialogProps {
  map: CemeteryMap;
  location: CemeteryMapLocation;
  onClose: () => void;
}

/** 印刷する前に見せる、紙の見本 */
export function GraveGuideDialog({ map, location, onClose }: GraveGuideDialogProps) {
  const sheet = useRef<SVGSVGElement>(null);
  const [showName, setShowName] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const inside = useInsideMap(location);

  const print = () => {
    if (sheet.current) setIsBlocked(!printSvg(sheet.current, 'お墓のご案内'));
  };

  return (
    <BaseDialog
      isOpen
      onClose={onClose}
      title="お墓のご案内"
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            閉じる
          </Button>
          <Button variant="matsu" disabled={inside === undefined} onClick={print}>
            印刷する
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-sumi">
        {isBlocked && (
          <p role="alert" className="text-beni">
            印刷の画面を開けませんでした。ブラウザで、このサイトのポップアップを許可してから、もう一度押してください。
          </p>
        )}
        {location.contractorName && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-matsu"
              checked={showName}
              onChange={(event) => setShowName(event.target.checked)}
            />
            名前を入れる
          </label>
        )}
        {location.facility && inside === null && (
          <p className="text-hai">建物の中の位置は載せられません。建物の場所だけを案内します。</p>
        )}
        {inside === undefined ? (
          <p className="text-hai">建物の中の図を読み込み中…</p>
        ) : (
          <div className="border border-gin">
            <GraveGuideSheet
              ref={sheet}
              map={map}
              location={location}
              plotMap={inside}
              showName={showName}
              printedOn={formatDate(new Date())}
            />
          </div>
        )}
      </div>
    </BaseDialog>
  );
}
