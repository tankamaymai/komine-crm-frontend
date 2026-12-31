import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface CemeteryMapPanelProps {
  label: string;
  heading: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** 地図の横（スマートフォンでは下）に出る欄の枠組み */
export function CemeteryMapPanel({ label, heading, onClose, children }: CemeteryMapPanelProps) {
  return (
    <aside
      aria-label={label}
      className="flex max-h-[45%] shrink-0 flex-col border-t border-gin bg-white md:max-h-none md:w-80 md:border-l md:border-t-0"
    >
      <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-3">
        <div className="min-w-0">{heading}</div>
        <button
          type="button"
          aria-label="閉じる"
          onClick={onClose}
          className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-elegant text-hai hover:bg-kinari hover:text-sumi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-matsu"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" aria-live="polite">
        {children}
      </div>
    </aside>
  );
}
