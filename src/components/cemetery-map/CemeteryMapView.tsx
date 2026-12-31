'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useCemeteryMap } from '@/hooks/useCemeteryMap';
import { useGraveLocation } from '@/hooks/useGraveLocation';
import { canPrintGuide } from '@/lib/cemetery-map/naming';
import { CemeteryFramePanel } from './CemeteryFramePanel';
import { CemeteryLocationPanel } from './CemeteryLocationPanel';
import { CemeteryMapCanvas } from './CemeteryMapCanvas';
import { CemeteryMapLegend } from './CemeteryMapLegend';
import { CemeteryMapSearch } from './CemeteryMapSearch';
import { GraveGuideDialog } from './GraveGuideDialog';

/** 地図で見ているもの。枠を押したか、お墓を探して選んだかのどちらか一つ */
type Focus =
  | { kind: 'frame'; frameId: string }
  | {
      kind: 'grave';
      contractPlotId: string;
      /** 選ぶたびに増える。同じお墓を選び直した時も地図を動かすため */
      turn: number;
    };

/** 見ているものを住所に残す。台帳から「戻る」で同じ場所を開くため */
function rememberFocus(focus: Focus | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete('frame');
  url.searchParams.delete('locate');
  if (focus?.kind === 'frame') url.searchParams.set('frame', focus.frameId);
  if (focus?.kind === 'grave') url.searchParams.set('locate', focus.contractPlotId);
  window.history.replaceState(window.history.state, '', url);
}

interface CemeteryMapViewProps {
  initialFrameId: string | null;
  /** 場所を見せる契約の番号。枠の指定より優先する */
  initialLocateId: string | null;
  /** 増えたら契約の状態を読み直す */
  refreshKey: number;
  canRegister: boolean;
  onShowSections: () => void;
}

export function CemeteryMapView({
  initialFrameId,
  initialLocateId,
  refreshKey,
  canRegister,
  onShowSections,
}: CemeteryMapViewProps) {
  const { map, isLoading, error, statuses, statusError, reload, refreshStatuses } =
    useCemeteryMap();
  const [focus, setFocus] = useState<Focus | null>(() => {
    if (initialLocateId) return { kind: 'grave', contractPlotId: initialLocateId, turn: 0 };
    return initialFrameId ? { kind: 'frame', frameId: initialFrameId } : null;
  });
  const graveId = focus?.kind === 'grave' ? focus.contractPlotId : null;
  const { location, hasFailed, retry } = useGraveLocation(graveId, refreshKey);

  /** 紙の見本を開くか。requested は枠の欄から頼まれた時で、確かめることが残っていれば開かない */
  const [guide, setGuide] = useState<'closed' | 'requested' | 'open'>('closed');

  const change = useCallback((next: Focus | null) => {
    setFocus(next);
    setGuide('closed');
    rememberFocus(next);
  }, []);
  const selectFrame = useCallback(
    (frameId: string | null) => change(frameId ? { kind: 'frame', frameId } : null),
    [change]
  );
  const turn = useRef(0);
  const locate = (contractPlotId: string) => {
    turn.current += 1;
    change({ kind: 'grave', contractPlotId, turn: turn.current });
  };
  const printFromFrame = (contractPlotId: string) => {
    locate(contractPlotId);
    setGuide('requested');
  };

  const lastRefreshKey = useRef(refreshKey);
  useEffect(() => {
    if (lastRefreshKey.current === refreshKey) return;
    lastRefreshKey.current = refreshKey;
    void refreshStatuses();
  }, [refreshKey, refreshStatuses]);

  if (isLoading) {
    return <p className="p-6 text-sm text-hai">地図を読み込み中…</p>;
  }
  if (error) {
    return (
      <EmptyState
        className="m-3 md:m-6"
        icon={<MapIcon className="h-6 w-6" />}
        title={error}
        description="通信の状態を確かめてから、もう一度お試しください。"
        action={<Button onClick={() => void reload()}>もう一度</Button>}
      />
    );
  }
  if (!map) {
    return (
      <EmptyState
        className="m-3 md:m-6"
        icon={<MapIcon className="h-6 w-6" />}
        title="地図のデータがまだ入っていません"
        description="今までの集計や区画図は「区画別」で見られます。"
        action={<Button onClick={onShowSections}>区画別を見る</Button>}
      />
    );
  }

  const frameId = focus?.kind === 'frame' ? focus.frameId : null;
  const selectedId = frameId && map.frames.some((frame) => frame.id === frameId) ? frameId : null;
  const mark =
    focus?.kind === 'grave' && location
      ? {
          key: `${focus.contractPlotId}:${focus.turn}`,
          frameIds: location.frameIds,
          sectionKey: location.sectionKey,
        }
      : null;

  const showsGuide =
    location !== null &&
    canPrintGuide(location) &&
    (guide === 'open' || (guide === 'requested' && !location.burialDue));

  return (
    <section aria-label="霊園地図" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 border-b border-gin bg-white px-3 py-2 md:flex-row md:items-center md:gap-4 md:px-4">
        <CemeteryMapSearch onPick={locate} />
        {statusError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-beni">
            <p>{statusError}</p>
            <Button size="sm" variant="outline" onClick={() => void refreshStatuses()}>
              もう一度
            </Button>
          </div>
        ) : (
          <CemeteryMapLegend />
        )}
      </div>
      <div className="flex min-h-[360px] flex-1 flex-col md:flex-row">
        <div className="min-h-0 min-w-0 flex-1">
          <CemeteryMapCanvas
            map={map}
            statuses={statuses}
            selectedId={selectedId}
            mark={mark}
            onSelect={selectFrame}
          />
        </div>
        {selectedId && (
          <CemeteryFramePanel
            frameId={selectedId}
            status={statuses?.[selectedId] ?? null}
            refreshKey={refreshKey}
            canRegister={canRegister}
            onPrint={printFromFrame}
            onClose={() => change(null)}
          />
        )}
        {graveId && (
          <CemeteryLocationPanel
            location={location}
            hasFailed={hasFailed}
            onRetry={retry}
            onPrint={() => setGuide('open')}
            onClose={() => change(null)}
          />
        )}
      </div>
      {showsGuide && (
        <GraveGuideDialog map={map} location={location} onClose={() => setGuide('closed')} />
      )}
    </section>
  );
}
