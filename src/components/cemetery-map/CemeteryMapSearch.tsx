'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchCemeteryMap } from '@/lib/api/cemetery-map';
import { areaText, plotNumberText } from '@/lib/cemetery-map/naming';
import type { CemeterySearchResult } from '@/lib/cemetery-map/types';
import { toHalfWidth } from '@/lib/plot-maps/overlay';

const HINT = '名前・故人名・電話・区画番号で探す';

type SearchState =
  | { kind: 'idle' }
  | { kind: 'searching' }
  | { kind: 'failed' }
  | { kind: 'found'; query: string; result: CemeterySearchResult };

interface CemeteryMapSearchProps {
  onPick: (contractPlotId: string) => void;
}

/** 案内するお墓を探す。同じ名前の別の家があるので、1件でも自動では決めない */
export function CemeteryMapSearch({ onPick }: CemeteryMapSearchProps) {
  const [text, setText] = useState('');
  const [state, setState] = useState<SearchState>({ kind: 'idle' });
  const sequence = useRef(0);

  const close = () => {
    sequence.current += 1;
    setState({ kind: 'idle' });
  };

  const run = async (query: string, page: number) => {
    const request = ++sequence.current;
    setState({ kind: 'searching' });
    const response = await searchCemeteryMap(query, page).catch(() => null);
    if (request !== sequence.current) return;
    setState(
      response?.success ? { kind: 'found', query, result: response.data } : { kind: 'failed' }
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const query = toHalfWidth(text).trim();
    if (query) void run(query, 1);
  };

  return (
    <div
      className="relative w-full md:max-w-md"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <form role="search" className="flex gap-2" onSubmit={handleSubmit}>
        <Input
          type="search"
          aria-label={HINT}
          placeholder={HINT}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={100}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            close();
          }}
          className="min-w-0 flex-1 px-3 text-base md:text-sm"
        />
        <Button type="submit" variant="matsu" className="shrink-0">
          検索
        </Button>
      </form>
      {state.kind !== 'idle' && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-elegant border border-gin bg-white p-3 text-sm text-sumi shadow-elegant">
          {state.kind === 'searching' && <p role="status">探しています…</p>}
          {state.kind === 'failed' && (
            <p role="alert" className="text-beni">
              探せませんでした。通信の状態を確かめて、もう一度「検索」を押してください。
            </p>
          )}
          {state.kind === 'found' && state.result.total === 0 && (
            <p role="status">
              契約中・予約のお墓が見つかりません。名字だけ、番号だけでも探せます。
            </p>
          )}
          {state.kind === 'found' && state.result.total > 0 && (
            <Candidates
              result={state.result}
              onPick={(id) => {
                close();
                onPick(id);
              }}
              onPage={(page) => void run(state.query, page)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function Candidates({
  result: { items, total, page, pageSize },
  onPick,
  onPage,
}: {
  result: CemeterySearchResult;
  onPick: (contractPlotId: string) => void;
  onPage: (page: number) => void;
}) {
  return (
    <>
      <p role="status" className="mb-1 flex justify-between gap-2 text-hai">
        <span>ご案内するお墓を選んでください</span>
        <span className="shrink-0 tabular-nums">{total}件</span>
      </p>
      <ul className="max-h-[45vh] divide-y divide-gin overflow-y-auto">
        {items.map((item) => (
          <li key={item.contractPlotId}>
            <button
              type="button"
              onClick={() => onPick(item.contractPlotId)}
              className="w-full rounded-elegant px-2 py-2 text-left hover:bg-kinari focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-matsu"
            >
              <span className="block break-words font-semibold">
                {item.contractorName ?? '契約者の名前なし'}
                {item.status === 'reserved' && (
                  <span className="ml-2 text-xs font-normal text-hai">予約</span>
                )}
              </span>
              <span className="block tabular-nums">
                {item.period} {areaText(item.areaName)} {plotNumberText(item)}
              </span>
              {item.buriedNames.length > 0 && (
                <span className="block break-words text-xs text-hai">
                  故人 {item.buriedNames.join('・')}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {total > pageSize && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-gin pt-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            前へ
          </Button>
          <span className="tabular-nums text-hai">
            {page} / {Math.ceil(total / pageSize)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page * pageSize >= total}
            onClick={() => onPage(page + 1)}
          >
            次へ
          </Button>
        </div>
      )}
    </>
  );
}
