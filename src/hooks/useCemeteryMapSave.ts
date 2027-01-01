import { useCallback, useRef, useState } from 'react';
import type { ApiResponse } from '@/lib/api/types';
import type { CemeteryMapEditResult } from '@/lib/cemetery-map/types';
import { showSuccess } from '@/lib/toast';

export interface CemeteryMapSaver {
  isSaving: boolean;
  error: { message: string; needsReread: boolean } | null;
  /** 送って、できたら message を知らせる */
  save: (send: () => Promise<ApiResponse<CemeteryMapEditResult>>, message: string) => void;
  clearError: () => void;
}

/** 地図を直す内容を送る。送っている間の二度押しは受け付けない */
export function useCemeteryMapSave(onSaved: (frameIds: string[]) => void): CemeteryMapSaver {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<CemeteryMapSaver['error']>(null);
  const isBusy = useRef(false);

  const save: CemeteryMapSaver['save'] = async (send, message) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setIsSaving(true);
    setError(null);
    const response = await send().catch(() => null);
    isBusy.current = false;
    setIsSaving(false);
    if (response?.success) {
      showSuccess(message);
      onSaved(response.data.frameIds);
      return;
    }
    setError({
      message: response?.error.message ?? '保存できませんでした。通信の状態を確かめてください',
      needsReread: response?.error.code === 'CONFLICT',
    });
  };

  return { isSaving, error, save, clearError: useCallback(() => setError(null), []) };
}
