'use client';

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  RotateCw,
  type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CemeteryMapSaver } from '@/hooks/useCemeteryMapSave';
import { addFrame } from '@/lib/api/cemetery-map';
import type { NewFrameDraft, PlacingPlot } from '@/lib/cemetery-map/edit';
import { labelBox, moveQuad, resizeQuad, turnQuad } from '@/lib/cemetery-map/geometry';
import { areaText, frameText, plotNumberText } from '@/lib/cemetery-map/naming';
import type { CemeteryMapFrame, MapPoint } from '@/lib/cemetery-map/types';
import { CemeteryMapPanel } from './CemeteryMapPanel';
import { CemeteryMapSaveError } from './CemeteryMapSaveError';

/** 1回押した時に動かす長さ（枠の短い辺に対する割合）・回す角度・大きさの変わり方 */
const MOVE_RATIO = 0.1;
const TURN_DEGREES = 2;
const SIZE_RATIO = 1.05;

interface ShapeAction {
  label: string;
  icon?: LucideIcon;
  change: (corners: MapPoint[]) => MapPoint[];
}

const move =
  (x: number, y: number) =>
  (corners: MapPoint[]): MapPoint[] => {
    const { w, h } = labelBox(corners);
    const step = Math.min(w, h) * MOVE_RATIO;
    return moveQuad(corners, x * step, y * step);
  };

const MOVES: ShapeAction[] = [
  { label: '左へ動かす', icon: ArrowLeft, change: move(-1, 0) },
  { label: '上へ動かす', icon: ArrowUp, change: move(0, -1) },
  { label: '下へ動かす', icon: ArrowDown, change: move(0, 1) },
  { label: '右へ動かす', icon: ArrowRight, change: move(1, 0) },
];
const TURNS: ShapeAction[] = [
  { label: '左へ回す', icon: RotateCcw, change: (corners) => turnQuad(corners, -TURN_DEGREES) },
  { label: '右へ回す', icon: RotateCw, change: (corners) => turnQuad(corners, TURN_DEGREES) },
];
const SIZES: ShapeAction[] = [
  { label: '横を広く', change: (corners) => resizeQuad(corners, SIZE_RATIO, 1) },
  { label: '横を狭く', change: (corners) => resizeQuad(corners, 1 / SIZE_RATIO, 1) },
  { label: '縦を長く', change: (corners) => resizeQuad(corners, 1, SIZE_RATIO) },
  { label: '縦を短く', change: (corners) => resizeQuad(corners, 1, 1 / SIZE_RATIO) },
];

function ShapeButtons({
  title,
  actions,
  onChange,
}: {
  title: string;
  actions: ShapeAction[];
  onChange: (change: ShapeAction['change']) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-1 text-hai">{title}</p>
      <div className="flex flex-wrap gap-2">
        {actions.map(({ label, icon: Icon, change }) => (
          <Button
            key={label}
            size="sm"
            variant="outline"
            className="min-h-[44px] min-w-[44px] md:min-h-0"
            aria-label={label}
            title={label}
            onClick={() => onChange(change)}
          >
            {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : label}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** 「119番の枠」。番号の無い枠や、いくつもある時は短くまとめる */
function overlapText(frames: CemeteryMapFrame[]): string {
  const [first] = frames;
  const name = first?.label ? `${frameText(first)}の枠` : '今ある枠';
  return frames.length > 1 ? `${name}など${frames.length}つ` : name;
}

interface AddFramePanelProps {
  plot: PlacingPlot;
  frame: NewFrameDraft;
  keepOthers: boolean;
  /** 重なっている、今ある枠 */
  overlapped: CemeteryMapFrame[];
  saver: CemeteryMapSaver;
  onChange: (frame: NewFrameDraft) => void;
  onReread: () => void;
  onBack: () => void;
}

/** 地図に無い枠を描いて足す欄 */
export function AddFramePanel({
  plot,
  frame,
  keepOthers,
  overlapped,
  saver,
  onChange,
  onReread,
  onBack,
}: AddFramePanelProps) {
  const labelId = useId();
  const name = plotNumberText(plot);
  const reshape = (change: ShapeAction['change']) =>
    onChange({ ...frame, corners: change(frame.corners) });

  const save = () =>
    saver.save(
      () =>
        addFrame({
          sectionKey: frame.sectionKey,
          label: frame.label.trim() || null,
          corners: frame.corners,
          physicalPlotIds: [plot.physicalPlotId],
          ...(keepOthers ? { keepOthers: true } : {}),
        }),
      `${name}の枠を足しました`
    );

  return (
    <CemeteryMapPanel
      label="枠を足す"
      onClose={onBack}
      heading={
        <>
          <p className="text-xs text-hai">枠を足す・{areaText(plot.areaName)}</p>
          <h2 className="break-words font-mincho text-lg text-sumi">{name}</h2>
        </>
      }
    >
      <div className="space-y-4 text-sm text-sumi">
        <CemeteryMapSaveError error={saver.error} onReread={onReread} />
        <p>赤い枠を引っぱって、お墓のある場所に合わせてください。</p>
        <ShapeButtons title="少しずつ動かす" actions={MOVES} onChange={reshape} />
        <ShapeButtons title="向き" actions={TURNS} onChange={reshape} />
        <ShapeButtons title="大きさ" actions={SIZES} onChange={reshape} />
        <div>
          <label htmlFor={labelId} className="mb-1 block text-hai">
            枠に書く番号
          </label>
          <Input
            id={labelId}
            value={frame.label}
            maxLength={200}
            onChange={(event) => onChange({ ...frame, label: event.target.value })}
          />
        </div>
        <div role="status">
          {overlapped.length > 0 && (
            <p className="text-kohaku-dark">
              {overlapText(overlapped)}と重なっています。このまま足すと、番号が読みにくくなります。
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={saver.isSaving} onClick={onBack}>
            戻る
          </Button>
          <Button
            size="sm"
            variant="matsu"
            className="flex-1"
            disabled={saver.isSaving}
            onClick={save}
          >
            この枠を足す
          </Button>
        </div>
      </div>
    </CemeteryMapPanel>
  );
}
