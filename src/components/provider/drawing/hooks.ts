import { useShallow } from "zustand/react/shallow";
import { useDrawingStore } from "./store";

export function useDrawing() {
  return useDrawingStore(
    useShallow((s) => ({
      type: s.type,
      isFirstLoaded: s.isFirstLoaded,
      loading: s.loading,
      syncing: s.syncing,
      info: s.info,
      nodes: s.nodes,
      edges: s.edges,
      error: s.error,
    })),
  );
}

export const useDrawingType = () => useDrawingStore((s) => s.type);

export const useDrawingIsFirstLoading = () =>
  useDrawingStore((s) => s.isFirstLoaded);

export const useDrawingLoadingStatus = () => useDrawingStore((s) => s.loading);

export const useDrawingSyncingStatus = () => useDrawingStore((s) => s.syncing);

export const useDrawingDiagramDTO = () => useDrawingStore((s) => s.info);

export const useDrawingNodes = () => useDrawingStore((s) => s.nodes);

export const useDrawingEdges = () => useDrawingStore((s) => s.edges);

export const useDrawingError = () => useDrawingStore((s) => s.error);

export const useDrawingSetType = () => useDrawingStore((s) => s.setType);

export const useDrawingFetchData = () =>
  useDrawingStore((s) => s.fetchDiagramData);

export const useDrawingFetchNodeAndEdge = () =>
  useDrawingStore((s) => s.fetchNodeAndEdgeData);

export const useDrawingUpdateDiagram = () =>
  useDrawingStore((s) => s.updateDiagramData);

export const useDrawingUpdateNodes = () =>
  useDrawingStore((s) => s.updateNodeData);

export const useDrawingUpdateEdges = () =>
  useDrawingStore((s) => s.updateEdgeData);
