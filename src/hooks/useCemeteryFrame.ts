import { useCallback, useEffect, useState } from 'react';
import { getCemeteryMapFrame } from '@/lib/api/cemetery-map';
import type { CemeteryFrameDetail } from '@/lib/cemetery-map/types';

/** 1つの枠の詳しい内容。version が変わったら読み直す */
export function useCemeteryFrame(frameId: string | null, version: string) {
  const [result, setResult] = useState<{
    frameId: string;
    version: string;
    detail: CemeteryFrameDetail | null;
  }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!frameId) return;
    let isCurrent = true;
    void getCemeteryMapFrame(frameId)
      .catch(() => null)
      .then((response) => {
        if (!isCurrent) return;
        setResult({ frameId, version, detail: response?.success ? response.data : null });
      });
    return () => {
      isCurrent = false;
    };
  }, [frameId, version, attempt]);

  const current = result?.frameId === frameId ? result : undefined;
  return {
    detail: current?.detail ?? null,
    /** 読み直しが済むまで false。古い更新日時のまま保存しないため */
    isFresh: current?.version === version && current.detail !== null,
    hasFailed: current !== undefined && current.detail === null,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
