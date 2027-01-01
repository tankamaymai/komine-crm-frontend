'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { areaText, canPrintGuide, plotNumberText } from '@/lib/cemetery-map/naming';
import type { CemeteryMapLocation } from '@/lib/cemetery-map/types';
import { cn } from '@/lib/utils';
import { CemeteryMapPanel } from './CemeteryMapPanel';

function note({ state, status, sectionKey }: CemeteryMapLocation): string | null {
  if (state === 'terminated') return 'この契約は解約済みです。お墓の場所は案内できません。';
  if (state === 'unplaced') {
    return sectionKey
      ? '場所が未登録です。地図の点線の中のどこかにあります。'
      : '場所が未登録です。地図のどこにあるか、まだ分かりません。';
  }
  return status === 'vacant' ? '契約も予約もない区画です。' : null;
}

interface CemeteryLocationPanelProps {
  /** null = まだ読めていない */
  location: CemeteryMapLocation | null;
  hasFailed: boolean;
  onRetry: () => void;
  onPrint: () => void;
  /** 場所が未登録の時に、地図で決める。null = 見るだけの人 */
  onPlace: (() => void) | null;
  onClose: () => void;
}

/** 探して選んだお墓の欄 */
export function CemeteryLocationPanel({
  location,
  hasFailed,
  onRetry,
  onPrint,
  onPlace,
  onClose,
}: CemeteryLocationPanelProps) {
  const [confirmedId, setConfirmedId] = useState<string | null>(null);
  const isConfirmed = !location?.burialDue || confirmedId === location.contractPlotId;
  const message = location && note(location);

  return (
    <CemeteryMapPanel
      label="ご案内するお墓"
      onClose={onClose}
      heading={
        location && (
          <>
            <p className="text-xs text-hai">
              {location.period} {areaText(location.sectionTitle)}
            </p>
            <h2 className="break-words font-mincho text-lg text-sumi">
              {plotNumberText(location)}
            </h2>
          </>
        )
      }
    >
      {!location && !hasFailed && <p className="text-sm text-hai">お墓の場所を読み込み中…</p>}
      {!location && hasFailed && (
        <div role="alert" className="space-y-3 text-sm text-beni">
          <p>お墓の場所を読み込めませんでした</p>
          <Button size="sm" variant="outline" onClick={onRetry}>
            もう一度
          </Button>
        </div>
      )}
      {location && (
        <div className="space-y-3 text-sm text-sumi">
          {location.contractorName && (
            <p className="break-words text-base font-semibold">{location.contractorName} 様</p>
          )}
          {location.status === 'reserved' && location.state === 'placed' && (
            <p className="text-hai">予約の区画です。</p>
          )}
          {message && <p className="text-kohaku-dark">{message}</p>}
          {onPlace && location.state === 'unplaced' && (
            <Button variant="matsu" size="sm" className="w-full" onClick={onPlace}>
              場所を決める
            </Button>
          )}
          {canPrintGuide(location) && location.burialDue && (
            <div className="rounded-elegant border border-kohaku-200 bg-kohaku-50 p-3">
              <p>合祀の予定日を過ぎています。合祀に移したあとでないか確かめてください。</p>
              <label className="mt-2 flex items-start gap-2 font-semibold">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-matsu"
                  checked={isConfirmed}
                  onChange={(event) =>
                    setConfirmedId(event.target.checked ? location.contractPlotId : null)
                  }
                />
                まだこのお墓にあることを確かめました
              </label>
            </div>
          )}
          {canPrintGuide(location) && (
            <Button
              variant="matsu"
              size="sm"
              className="w-full"
              disabled={!isConfirmed}
              onClick={onPrint}
            >
              ご案内を印刷する
            </Button>
          )}
          <Link
            href={`/plots/${location.contractPlotId}`}
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full')}
          >
            台帳を開く
          </Link>
        </div>
      )}
    </CemeteryMapPanel>
  );
}
