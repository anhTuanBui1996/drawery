import {
  changedSyncFields,
  edgeChanged,
  nodeChanged,
  nodeLiveChanged,
  trackChanges,
} from "../helpers";
import type { DrawingSlice } from "../types";

// Local updates (from the flow): tracked as pending changes
export const createLocalSlice: DrawingSlice<
  "updateDiagramData" | "updateNodeData" | "updateEdgeData"
> = (set) => ({
  updateDiagramData: async (newDiagram) => {
    set((s) => {
      // Only edits of synced fields on an already loaded diagram are persisted
      const changed = s.info ? changedSyncFields(s.info, newDiagram) : [];
      for (const f of changed) {
        s.pending.diagram.add(f);
        s.live.diagram.add(f);
      }
      const hasChanges = changed.length > 0;
      return {
        info: newDiagram,
        dirtyVersion: s.dirtyVersion + (hasChanges ? 1 : 0),
        liveVersion: s.liveVersion + (hasChanges ? 1 : 0),
      };
    });
  },

  updateNodeData: async (nodes) => {
    set((s) => {
      if (nodes === s.nodes) return s;
      const touched = trackChanges(
        s.nodes,
        nodes,
        nodeChanged,
        s.pending.nodes,
        s.pending.deletedNodes,
      );
      const liveTouched = trackChanges(
        s.nodes,
        nodes,
        nodeLiveChanged,
        s.live.nodes,
        s.live.deletedNodes,
      );
      return {
        nodes,
        dirtyVersion: s.dirtyVersion + (touched ? 1 : 0),
        liveVersion: s.liveVersion + (liveTouched ? 1 : 0),
      };
    });
  },

  updateEdgeData: async (edges) => {
    set((s) => {
      if (edges === s.edges) return s;
      const touched = trackChanges(
        s.edges,
        edges,
        edgeChanged,
        s.pending.edges,
        s.pending.deletedEdges,
      );
      const liveTouched = trackChanges(
        s.edges,
        edges,
        edgeChanged,
        s.live.edges,
        s.live.deletedEdges,
      );
      return {
        edges,
        dirtyVersion: s.dirtyVersion + (touched ? 1 : 0),
        liveVersion: s.liveVersion + (liveTouched ? 1 : 0),
      };
    });
  },
});
