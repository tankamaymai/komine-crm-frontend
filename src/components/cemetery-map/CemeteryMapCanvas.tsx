'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Maximize, Minus, Plus, type LucideIcon } from 'lucide-react';
import {
  LABEL_SCALE,
  NEAR_SCALE,
  boundsOf,
  clampView,
  contentBounds,
  fitView,
  isInView,
  panBy,
  pointsAttr,
  unionBounds,
  viewBoxOf,
  viewOf,
  zoomAt,
  type MapBounds,
  type MapView,
  type ScreenSize,
} from '@/lib/cemetery-map/geometry';
import { MAP_COLORS } from '@/lib/cemetery-map/look';
import type { CemeteryFrameStatuses, CemeteryMap, MapPoint } from '@/lib/cemetery-map/types';
import { BaseLayer, FrameLayer, NameLayer, NumberLayer, StatusPaints } from './CemeteryMapLayers';
import { CemeteryMapCandidates, CemeteryMapDrafts, type CemeteryMapDraft } from './CemeteryMapDrafts';
import { CemeteryMapMark } from './CemeteryMapMark';

/** 1つの墓所を見せる時の大きさ */
const CLOSE_SCALE = 6;
const BUTTON_ZOOM = 1.6;
const KEY_PAN = 80;
/** これより動いたら、押したのではなく動かしたとみなす（px） */
const DRAG_DISTANCE = { mouse: 5, touch: 10 };

interface Gesture {
  frameId: string | null;
  /** 直している途中の枠をつかんでいる */
  isDraft: boolean;
  x: number;
  y: number;
  moved: boolean;
}

function ControlButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center border-b border-gin text-sumi transition-colors last:border-b-0 hover:bg-kinari focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-matsu"
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

/** 案内するお墓。key が変わるたびに、その場所へ地図を動かす */
export interface CemeteryMapMarkTarget {
  key: string;
  frameIds: string[];
  /** 枠が決まっていない時に示す区 */
  sectionKey: string | null;
}

interface CemeteryMapCanvasProps {
  map: CemeteryMap;
  /** null = 読めていない。色を付けない */
  statuses: CemeteryFrameStatuses | null;
  selectedId: string | null;
  mark: CemeteryMapMarkTarget | null;
  /** 場所を決める時の候補の枠 */
  candidateIds?: string[];
  /** 直している途中の、まだ保存していない枠 */
  drafts?: CemeteryMapDraft[];
  /** 下書きを引っぱった時に、地図の長さで動いた分を渡す */
  onDraftMove?: (dx: number, dy: number) => void;
  /** key が変わるたびに、この範囲へ地図を動かす */
  focusOn?: { key: string; points: MapPoint[] } | null;
  onSelect: (frameId: string | null) => void;
}

const NO_IDS: string[] = [];
const NO_DRAFTS: CemeteryMapDraft[] = [];

/**
 * 霊園の地図。動かすたびに数千の枠を描き直さないよう、
 * 見えている範囲は React の状態にせず viewBox を直接書き換える。
 */
export function CemeteryMapCanvas({
  map,
  statuses,
  selectedId,
  mark,
  candidateIds = NO_IDS,
  drafts = NO_DRAFTS,
  onDraftMove,
  focusOn = null,
  onSelect,
}: CemeteryMapCanvasProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const sizeRef = useRef<ScreenSize>({ width: 0, height: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture | null>(null);
  const paintPrefix = `cemetery${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const bounds = useMemo(() => contentBounds(map), [map]);
  const framesById = useMemo(() => new Map(map.frames.map((frame) => [frame.id, frame])), [map]);
  const selected = selectedId ? framesById.get(selectedId) : undefined;
  const markedFrames = mark?.frameIds.flatMap((id) => framesById.get(id) ?? []) ?? [];
  const candidates = candidateIds.flatMap((id) => framesById.get(id) ?? []);
  const markedSection = map.base.sections.find((section) => section.key === mark?.sectionKey);

  /** 画面の外に出したくない範囲 */
  const target =
    drafts.length > 0
      ? unionBounds(drafts.map((draft) => boundsOf(draft.corners)))
      : selected
        ? boundsOf(selected.corners)
        : markedFrames.length > 0
          ? unionBounds(markedFrames.map((frame) => boundsOf(frame.corners)))
          : markedSection && markedSection.outline.length > 0
            ? boundsOf(markedSection.outline.flat())
            : null;
  const targetRef = useRef(target);
  useLayoutEffect(() => {
    targetRef.current = target;
  });

  const show = useCallback((view: MapView) => {
    viewRef.current = view;
    svgRef.current?.setAttribute('viewBox', viewBoxOf(view, sizeRef.current));
    areaRef.current?.toggleAttribute('data-far', view.k < LABEL_SCALE);
    areaRef.current?.toggleAttribute('data-near', view.k >= NEAR_SCALE);
  }, []);

  const zoom = useCallback(
    (factor: number, point?: { x: number; y: number }) => {
      const { width, height } = sizeRef.current;
      if (!viewRef.current) return;
      show(
        zoomAt(viewRef.current, factor, point ?? { x: width / 2, y: height / 2 }, bounds, sizeRef.current)
      );
    },
    [bounds, show]
  );

  const pan = useCallback(
    (dx: number, dy: number) => {
      if (!viewRef.current) return;
      show(clampView(panBy(viewRef.current, dx, dy), bounds, sizeRef.current));
    },
    [bounds, show]
  );

  const showWhole = useCallback(() => {
    if (sizeRef.current.width > 0) show(fitView(bounds, sizeRef.current));
  }, [bounds, show]);

  const closeUp = useCallback(
    (box: MapBounds, maxScale = CLOSE_SCALE) => {
      const view = viewOf(box, sizeRef.current, 1.6);
      return clampView({ ...view, k: Math.min(maxScale, view.k) }, bounds, sizeRef.current);
    },
    [bounds]
  );

  // 大きさが決まった時と変わった時
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;

    const resize = () => {
      const { width, height } = area.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const before = { view: viewRef.current, size: sizeRef.current };
      const size = { width, height };
      sizeRef.current = size;

      const whole = fitView(bounds, size);
      if (!before.view) {
        show(targetRef.current ? closeUp(targetRef.current) : whole);
        return;
      }
      if (before.view.k <= fitView(bounds, before.size).k * 1.001) {
        show(whole);
        return;
      }
      const next = clampView(before.view, bounds, size);
      const box = targetRef.current;
      const isLost =
        box && isInView(box, before.view, before.size) && !isInView(box, next, size);
      show(isLost ? closeUp(box, next.k) : next);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    return () => observer.disconnect();
  }, [bounds, closeUp, show]);

  // 地図の外で選ばれたお墓へ動く
  const markKey = mark?.key;
  useLayoutEffect(() => {
    if (markKey && targetRef.current && viewRef.current) show(closeUp(targetRef.current));
  }, [markKey, closeUp, show]);

  const focusRef = useRef(focusOn);
  useLayoutEffect(() => {
    focusRef.current = focusOn;
  });
  const focusKey = focusOn?.key;
  useLayoutEffect(() => {
    const points = focusRef.current?.points ?? [];
    if (focusKey && points.length > 0 && viewRef.current) show(closeUp(boundsOf(points)));
  }, [focusKey, closeUp, show]);

  // React の onWheel ではページの動きを止められない
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = area.getBoundingClientRect();
      const pixels = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16;
      // トラックパッドで広げる操作は、ctrl 付きの小さな値で届く
      const factor = Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.002));
      zoom(factor, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    };
    area.addEventListener('wheel', handleWheel, { passive: false });
    return () => area.removeEventListener('wheel', handleWheel);
  }, [zoom]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (pointers.current.size > 1) {
      if (gesture.current) gesture.current.moved = true;
      return;
    }
    gesture.current = {
      frameId:
        (event.target as Element).closest('[data-frame-id]')?.getAttribute('data-frame-id') ?? null,
      isDraft: (event.target as Element).closest('[data-draft]') !== null,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(event.pointerId);
    const current = gesture.current;
    if (!last || !current) return;
    const now = { x: event.clientX, y: event.clientY };

    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const rect = event.currentTarget.getBoundingClientRect();
      const distance = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
      pan((now.x - last.x) / 2, (now.y - last.y) / 2);
      zoom(distance(now) / Math.max(1, distance(last)), {
        x: (now.x + other.x) / 2 - rect.left,
        y: (now.y + other.y) / 2 - rect.top,
      });
    } else {
      if (!current.moved) {
        const limit = event.pointerType === 'mouse' ? DRAG_DISTANCE.mouse : DRAG_DISTANCE.touch;
        if (Math.hypot(now.x - current.x, now.y - current.y) <= limit) return;
        current.moved = true;
      }
      if (current.isDraft && onDraftMove) {
        const { k } = viewRef.current ?? { k: 1 };
        onDraftMove((now.x - last.x) / k, (now.y - last.y) / k);
      } else {
        pan(now.x - last.x, now.y - last.y);
      }
    }
    pointers.current.set(event.pointerId, now);
  };

  const press = (frameId: string | null, x: number, y: number) => {
    const isFar = (viewRef.current?.k ?? 0) < LABEL_SCALE;
    if (frameId && isFar && framesById.get(frameId)?.kind === 'grave') {
      // この大きさでは隣の墓所と押し分けられないので、選ばずに近づく
      const rect = areaRef.current?.getBoundingClientRect();
      zoom((LABEL_SCALE * 3) / (viewRef.current?.k ?? 1), {
        x: x - (rect?.left ?? 0),
        y: y - (rect?.top ?? 0),
      });
      return;
    }
    onSelect(frameId);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId) || pointers.current.size > 0) return;
    const finished = gesture.current;
    gesture.current = null;
    if (finished && !finished.moved && !finished.isDraft) press(finished.frameId, finished.x, finished.y);
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => pan(KEY_PAN, 0),
      ArrowRight: () => pan(-KEY_PAN, 0),
      ArrowUp: () => pan(0, KEY_PAN),
      ArrowDown: () => pan(0, -KEY_PAN),
      '+': () => zoom(BUTTON_ZOOM),
      ';': () => zoom(BUTTON_ZOOM),
      '=': () => zoom(BUTTON_ZOOM),
      '-': () => zoom(1 / BUTTON_ZOOM),
      '0': showWhole,
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={areaRef}
        role="group"
        aria-label="霊園の地図。矢印キーで移動、プラスとマイナスで拡大・縮小、0で全体に戻ります"
        tabIndex={0}
        className="group/map h-full w-full cursor-grab touch-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-matsu"
        style={{ backgroundColor: MAP_COLORS.paper }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onKeyDown={handleKeyDown}
      >
        <svg ref={svgRef} className="block h-full w-full font-sans">
          <StatusPaints prefix={paintPrefix} />
          <BaseLayer map={map} />
          <FrameLayer frames={map.frames} statuses={statuses} prefix={paintPrefix} />
          <NumberLayer frames={map.frames} />
          <NameLayer map={map} />
          {mark && <CemeteryMapMark frames={markedFrames} section={markedSection} />}
          <CemeteryMapCandidates frames={candidates} />
          {selected && (
            <g
              data-selected-frame={selected.id}
              pointerEvents="none"
              fill="none"
              strokeLinejoin="round"
            >
              <polygon
                points={pointsAttr(selected.corners)}
                stroke={MAP_COLORS.halo}
                strokeWidth="8"
                vectorEffect="non-scaling-stroke"
              />
              <polygon
                points={pointsAttr(selected.corners)}
                stroke={MAP_COLORS.selected}
                strokeWidth="4"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
          <CemeteryMapDrafts drafts={drafts} isMovable={onDraftMove !== undefined} />
        </svg>
      </div>
      <div className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-elegant border border-gin bg-white shadow-elegant md:right-3 md:top-3">
        <ControlButton label="拡大" icon={Plus} onClick={() => zoom(BUTTON_ZOOM)} />
        <ControlButton label="縮小" icon={Minus} onClick={() => zoom(1 / BUTTON_ZOOM)} />
        <ControlButton label="全体に戻す" icon={Maximize} onClick={showWhole} />
      </div>
    </div>
  );
}
