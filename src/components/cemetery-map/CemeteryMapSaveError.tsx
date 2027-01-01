import { Button } from '@/components/ui/button';
import type { CemeteryMapSaver } from '@/hooks/useCemeteryMapSave';

/** 地図を直せなかった理由。ほかの人が先に直していた時は、読み直しを促す */
export function CemeteryMapSaveError({
  error,
  onReread,
}: {
  error: CemeteryMapSaver['error'];
  onReread: () => void;
}) {
  if (!error) return null;
  return (
    <div role="alert" className="space-y-2 rounded-elegant border border-beni p-3 text-sm text-beni">
      <p>{error.message}</p>
      {error.needsReread && (
        <Button size="sm" variant="outline" onClick={onReread}>
          地図を読み直す
        </Button>
      )}
    </div>
  );
}
