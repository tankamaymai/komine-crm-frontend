import { useCallback, useEffect, useState } from 'react';
import { getUnplacedPlots } from '@/lib/api/cemetery-map';
import type { UnplacedGroup } from '@/lib/cemetery-map/types';

/** 場所が未登録の区画の一覧。version が変わったら読み直す */
export function useUnplacedPlots(version: number) {
  const [groups, setGroups] = useState<UnplacedGroup[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    void getUnplacedPlots()
      .catch(() => null)
      .then((response) => {
        if (!isCurrent) return;
        setGroups(response?.success ? response.data.groups : null);
        setHasFailed(!response?.success);
      });
    return () => {
      isCurrent = false;
    };
  }, [version, attempt]);

  return { groups, hasFailed, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}
