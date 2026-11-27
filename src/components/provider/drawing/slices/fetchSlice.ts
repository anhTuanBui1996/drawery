import { DiagramDTO, EdgeDTO, NodeDTO } from "@/src/types/model/DiagramData";
import { toNodeRelationEdge, toTableNodeData } from "@/src/utils/client";
import { createPending } from "../helpers";
import type { DrawingSlice } from "../types";

export const createFetchSlice: DrawingSlice<
  "fetchDiagramData" | "fetchNodeAndEdgeData"
> = (set, get) => ({
  fetchDiagramData: async (diagramId, isFirstLoad) => {
    // Only the first load flips `isFirstLoaded` on; any other load turns it off at the start
    const first = isFirstLoad ? { isFirstLoaded: true } : {};
    set({ isFirstLoaded: !!isFirstLoad, loading: true, error: null });
    const fail = (error: any) => {
      console.error(error);
      set({ ...first, loading: false, error });
    };
    try {
      const { type } = get();
      const res = await fetch(`/api/data/${type}/${diagramId}/getDiagramInfo`, {
        headers: { "accept-language": get().locale },
      });
      const {
        success,
        diagramInfo,
        error,
      }: { success?: boolean; diagramInfo?: DiagramDTO; error: string } =
        await res.json();
      if (success && diagramInfo) {
        set({ ...first, loading: false, info: diagramInfo });
      } else {
        fail(error);
      }
    } catch (err) {
      fail(err);
    }
  },

  fetchNodeAndEdgeData: async (diagramId) => {
    set({ syncing: true, error: null });
    try {
      const { type } = get();
      const res = await fetch(
        `/api/data/${type}/${diagramId}/getDiagramNodesAndEdges`,
        { headers: { "accept-language": get().locale }, method: "GET" },
      );
      const {
        success,
        nodes,
        edges,
        error,
      }: {
        success?: boolean;
        nodes?: NodeDTO[];
        edges?: EdgeDTO[];
        error: string;
      } = await res.json();
      if (success && nodes && edges) {
        set((s) => ({
          syncing: false,
          nodes: nodes.map(toTableNodeData),
          edges: edges.map((edge) => toNodeRelationEdge(edge, nodes)),
          // Server state is the source of truth for nodes/edges after a full fetch.
          // A pending diagram edit is unrelated to that fetch, so keep it.
          pending: { ...createPending(), diagram: s.pending.diagram },
          live: createPending(),
        }));
      } else {
        console.error(error);
        set({ syncing: false, error });
      }
    } catch (err) {
      console.error(err);
      set({ syncing: false, error: err });
    }
  },
});
