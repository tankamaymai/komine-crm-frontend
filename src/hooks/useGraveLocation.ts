import { useCallback, useEffect, useState } from 'react';
import { locateContractPlot } from '@/lib/api/cemetery-map';
import type { CemeteryMapLocation } from '@/lib/cemetery-map/types';

/** 契約のお墓の場所を読む。refreshKey が増えたら読み直す */
export function useGraveLocation(contractPlotId: string | null, refreshKey: number) {
  const [result, setResult] = useState<{ id: string; location: CemeteryMapLocation | null }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!contractPlotId) return;
    let isCurrent = true;
    void locateContractPlot(contractPlotId)
      .catch(() => null)
      .then((response) => {
        if (!isCurrent) return;
        setResult({ id: contractPlotId, location: response?.success ? response.data : null });
      });
    return () => {
      isCurrent = false;
    };
  }, [contractPlotId, refreshKey, attempt]);

  const current = result?.id === contractPlotId ? result : undefined;
  const retry = useCallback(() => {
    setResult(undefined);
    setAttempt((n) => n + 1);
  }, []);

  return {
    location: current?.location ?? null,
    hasFailed: current !== undefined && current.location === null,
    retry,
  };
}
