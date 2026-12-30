'use client';

import { useRef, useState } from 'react';
import { Loader2, Search, UserCheck } from 'lucide-react';
import type { PlotDetailResponse, PlotListItem } from '@komine/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LegacyAwareValue } from '@/components/legacy-aware-value';
import { getPlotById, getPlots, getPrimaryCustomer } from '@/lib/api/plots';

const RESULT_LIMIT = 20;

interface DocumentRecipientPickerProps {
  recipient: PlotDetailResponse | null;
  onSelect: (plot: PlotDetailResponse) => void;
  /** 渡した時だけ「選び直す」を出す。作成中は宛名が混ざらないよう渡さない */
  onClear?: () => void;
}

/** 「書類管理」から作る書類を、だれの書類にするか選ぶ */
export function DocumentRecipientPicker({
  recipient,
  onSelect,
  onClear,
}: DocumentRecipientPickerProps) {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<PlotListItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 続けて探した時に、先に押した方の遅い結果で上書きしない
  const requestSeq = useRef(0);

  if (recipient) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-matsu-200 bg-white p-3 shadow-elegant-sm">
        <UserCheck className="h-4 w-4 shrink-0 text-matsu" />
        <p className="min-w-0 text-sm text-sumi">
          {getPrimaryCustomer(recipient)?.name ?? '契約者名なし'} 様の書類として残します
          <span className="ml-2 text-xs text-hai">
            {recipient.physicalPlot.areaName}{' '}
            <LegacyAwareValue
              value={recipient.physicalPlot.displayNumber || recipient.physicalPlot.plotNumber}
              kind="plotNumber"
            />
          </span>
        </p>
        {onClear && (
          <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={onClear}>
            選び直す
          </Button>
        )}
      </div>
    );
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const search = keyword.trim();
    if (!search) return;

    const seq = ++requestSeq.current;
    setIsLoading(true);
    setError(null);
    try {
      const response = await getPlots({ search, page: 1, limit: RESULT_LIMIT });
      if (seq !== requestSeq.current) return;
      if (response.success) {
        setResults(response.data.items);
        setTotal(response.data.total);
      } else {
        setResults(null);
        setError(response.error.message);
      }
    } finally {
      if (seq === requestSeq.current) setIsLoading(false);
    }
  };

  const handlePick = async (id: string) => {
    const seq = ++requestSeq.current;
    setIsLoading(true);
    setError(null);
    try {
      const response = await getPlotById(id);
      if (seq !== requestSeq.current) return;
      if (response.success) {
        setKeyword('');
        setResults(null);
        onSelect(response.data);
      } else {
        setError(response.error.message);
      }
    } finally {
      if (seq === requestSeq.current) setIsLoading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-kohaku-200 bg-white p-3 shadow-elegant-sm md:p-4">
      <div>
        <p className="text-sm font-medium text-sumi">だれの書類ですか？</p>
        <p className="mt-0.5 text-xs text-hai">
          選ぶと、宛名などが自動で入り、その人の書類の履歴に残ります。選ばないと、だれの履歴にも残りません。
        </p>
      </div>
      <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <Label htmlFor="document-recipient-search">名前か区画番号</Label>
          <Input
            id="document-recipient-search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={isLoading || !keyword.trim()}>
          {isLoading ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Search className="mr-1.5 h-4 w-4" />
          )}
          探す
        </Button>
      </form>

      {error && <p className="text-sm text-beni">取得できませんでした。{error}</p>}

      {results && results.length === 0 && (
        <p className="text-sm text-hai">見つかりませんでした。名前の一部や区画番号で探してください。</p>
      )}

      {results && results.length > 0 && (
        <>
          <ul className="max-h-72 divide-y divide-gin overflow-y-auto rounded-md border border-gin">
            {results.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => handlePick(p.id)}
                  disabled={isLoading}
                  className="flex w-full items-baseline gap-3 px-3 py-2 text-left text-sm text-sumi hover:bg-kinari disabled:opacity-50"
                >
                  <span className="w-32 shrink-0 text-xs text-hai">
                    {p.areaName}{' '}
                    <LegacyAwareValue value={p.displayNumber || p.plotNumber} kind="plotNumber" />
                  </span>
                  <span className="min-w-0 truncate">{p.customerName ?? '契約者名なし'}</span>
                  <span className="min-w-0 truncate text-xs text-hai">
                    {p.customerNameKana ?? ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {total > results.length && (
            <p className="text-xs text-hai">
              全部で{total}件あります。先頭の{results.length}
              件だけ出しています。名前を詳しく入れると絞り込めます。
            </p>
          )}
        </>
      )}
    </div>
  );
}
