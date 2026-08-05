import { useSyncExternalStore } from 'react';
import { editorSession } from '../stores/editorSession';

export function useEditorSession() {
  const version = useSyncExternalStore(
    (cb) => editorSession.subscribe(cb),
    editorSession.getSnapshot,
    editorSession.getSnapshot,
  );

  return {
    version,
    summaries: editorSession.getSummaries(),
    count: editorSession.getCount(),
    blocks: editorSession.getBlocks(),
    blockCount: editorSession.getBlockCount(),
    getCandidate: editorSession.getCandidate.bind(editorSession),
    getBlock: editorSession.getBlock.bind(editorSession),
    updateCandidate: editorSession.updateCandidate.bind(editorSession),
    addCandidate: editorSession.addCandidate.bind(editorSession),
    removeCandidate: editorSession.removeCandidate.bind(editorSession),
    mergeWithNext: editorSession.mergeWithNext.bind(editorSession),
    mergeWithPrev: editorSession.mergeWithPrev.bind(editorSession),
    moveUp: editorSession.moveUp.bind(editorSession),
    moveDown: editorSession.moveDown.bind(editorSession),
    duplicateCandidate: editorSession.duplicateCandidate.bind(editorSession),
    renumberAll: editorSession.renumberAll.bind(editorSession),
    autoExtractOptions: editorSession.autoExtractOptions.bind(editorSession),
    clearOptions: editorSession.clearOptions.bind(editorSession),
    splitCandidate: editorSession.splitCandidate.bind(editorSession),
    toggleReviewStatus: editorSession.toggleReviewStatus.bind(editorSession),
    batchSetReviewed: editorSession.batchSetReviewed.bind(editorSession),
    batchSetTopic: editorSession.batchSetTopic.bind(editorSession),
    batchSetType: editorSession.batchSetType.bind(editorSession),
    batchRemoveCandidates: editorSession.batchRemoveCandidates.bind(editorSession),
    setBlocks: editorSession.setBlocks.bind(editorSession),
    flush: editorSession.flush.bind(editorSession),
    getAllCandidates: editorSession.getAllCandidates.bind(editorSession),
  };
}
