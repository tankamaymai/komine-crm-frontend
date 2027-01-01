'use client';

import { useState } from 'react';
import type { CemeteryMapEditor } from '@/hooks/useCemeteryMapEdit';
import type { CemeteryMapFrame } from '@/lib/cemetery-map/types';
import { AddFramePanel } from './AddFramePanel';
import { PlacePlotPanel } from './PlacePlotPanel';
import { SplitFramePanel } from './SplitFramePanel';
import { UnplacedPlotsPanel, type UnplacedListView } from './UnplacedPlotsPanel';

interface CemeteryMapEditPanelProps {
  editor: CemeteryMapEditor;
  frames: CemeteryMapFrame[];
  canRegister: boolean;
}

/** 地図を直している間の欄 */
export function CemeteryMapEditPanel({ editor, frames, canRegister }: CemeteryMapEditPanelProps) {
  const [listView, setListView] = useState<UnplacedListView>({ openKey: null, showsVacant: false });
  const { edit, version, saver } = editor;

  if (edit?.kind === 'list') {
    return (
      <UnplacedPlotsPanel
        version={version}
        view={listView}
        onViewChange={setListView}
        onPick={canRegister ? editor.startFromList : null}
        onClose={editor.close}
      />
    );
  }
  if (edit?.kind === 'place') {
    return (
      <PlacePlotPanel
        key={edit.plot.physicalPlotId}
        plot={edit.plot}
        frameId={edit.frameId}
        candidates={frames.filter((frame) => edit.plot.candidateIds.includes(frame.id))}
        version={String(version)}
        saver={saver}
        onPickFrame={editor.showFrame}
        onAddFrame={editor.startAdding}
        onReread={editor.reread}
        onClose={editor.back}
      />
    );
  }
  if (edit?.kind === 'add') {
    return (
      <AddFramePanel
        plot={edit.plot}
        frame={edit.frame}
        keepOthers={edit.keepOthers}
        overlapped={editor.overlapped}
        saver={saver}
        onChange={editor.changeDraft}
        onReread={editor.reread}
        onBack={editor.back}
      />
    );
  }
  if (edit?.kind === 'split') {
    return (
      <SplitFramePanel
        frameId={edit.frameId}
        corners={editor.splitCorners}
        draft={edit.draft}
        version={String(version)}
        saver={saver}
        onChange={editor.changeSplit}
        onReread={editor.reread}
        onBack={editor.back}
      />
    );
  }
  return null;
}
