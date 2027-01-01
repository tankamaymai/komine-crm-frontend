'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getCemeteryMap, getCemeteryMapStatuses } from '@/lib/api/cemetery-map';
import type { CemeteryFrameStatuses, CemeteryMap } from '@/lib/cemetery-map/types';

export const STATUS_REFRESH_MS = 60_000;

function isSame(a: CemeteryFrameStatuses | null, b: CemeteryFrameStatuses): boolean {
  if (!a) return false;
  const keys = Object.keys(b);
  return keys.length === Object.keys(a).length && keys.every((key) => a[key] === b[key]);
}

/**
 * 霊園の地図と、枠ごとの契約の状態。
 * 形はめったに変わらないので最初に一度だけ、状態は60秒ごとと画面に戻った時にも読み直す。
 */
export function useCemeteryMap() {
  const [map, setMap] = useState<CemeteryMap | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<CemeteryFrameStatuses | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const latestStatusRequest = useRef(0);

  const refreshStatuses = useCallback(async () => {
    const request = ++latestStatusRequest.current;
    const response = await getCemeteryMapStatuses().catch(() => null);
    if (request !== latestStatusRequest.current) return;
    if (response?.success) {
      const next = response.data.statuses;
      setStatuses((current) => (isSame(current, next) ? current : next));
      setStatusError(null);
    } else {
      // 古い色を今の状態として見せない
      setStatuses(null);
      setStatusError('契約の状態を読み込めません');
    }
  }, []);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [response] = await Promise.all([getCemeteryMap().catch(() => null), refreshStatuses()]);
    if (response?.success) {
      setMap(response.data.map);
    } else {
      setMap(null);
      setError('地図を読み込めませんでした');
    }
    setIsLoading(false);
  }, [refreshStatuses]);

  /** 地図を直した後に使う。読めなくても、今出している地図は残す */
  const refreshMap = useCallback(async () => {
    const [response] = await Promise.all([getCemeteryMap().catch(() => null), refreshStatuses()]);
    if (response?.success && response.data.map) setMap(response.data.map);
  }, [refreshStatuses]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const hasMap = map !== null;
  useEffect(() => {
    if (!hasMap) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void refreshStatuses();
    };
    const timer = window.setInterval(refreshIfVisible, STATUS_REFRESH_MS);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [hasMap, refreshStatuses]);

  return { map, isLoading, error, statuses, statusError, reload, refreshMap, refreshStatuses };
}
