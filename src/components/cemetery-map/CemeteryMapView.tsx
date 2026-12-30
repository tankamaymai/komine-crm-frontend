'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useCemeteryMap } from '@/hooks/useCemeteryMap';
import { CemeteryFramePanel } from './CemeteryFramePanel';
import { CemeteryMapCanvas } from './CemeteryMapCanvas';
import { CemeteryMapLegend } from './CemeteryMapLegend';

/** 選んだ枠を住所に残す。台帳から「戻る」で同じ場所を開くため */
function rememberFrame(frameId: string | null) {
  const url = new URL(window.location.href);
  if (frameId) url.searchParams.set('frame', frameId);
  else url.searchParams.delete('frame');
  window.history.replaceState(window.history.state, '', url);
}

interface CemeteryMapViewProps {
  initialFrameId: string | null;
  /** 増えたら契約の状態を読み直す */
  refreshKey: number;
  canRegister: boolean;
  onShowSections: () => void;
}

export function CemeteryMapView({
  initialFrameId,
  refreshKey,
  canRegister,
  onShowSections,
}: CemeteryMapViewProps) {
  const { map, isLoading, error, statuses, statusError, reload, refreshStatuses } =
    useCemeteryMap();
  const [frameId, setFrameId] = useState(initialFrameId);

  const select = useCallback((next: string | null) => {
    setFrameId(next);
    rememberFrame(next);
  }, []);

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

  const selectedId = frameId && map.frames.some((frame) => frame.id === frameId) ? frameId : null;

  return (
    <section aria-label="霊園地図" className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-gin bg-white px-3 py-2 md:px-4">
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
            onSelect={select}
          />
        </div>
        {selectedId && (
          <CemeteryFramePanel
            frameId={selectedId}
            status={statuses?.[selectedId] ?? null}
            refreshKey={refreshKey}
            canRegister={canRegister}
            onClose={() => select(null)}
          />
        )}
      </div>
    </section>
  );
}
