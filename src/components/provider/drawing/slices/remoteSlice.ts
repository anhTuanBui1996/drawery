import { DiagramDTO } from "@/src/types/model/DiagramData";
import { NodeRelationEdge } from "@/src/types/model/ExtendedNodeEdge";
import { edgeEqual, jsonEqual, nodeEqual, pickSyncFields } from "../helpers";
import type { DrawingSlice } from "../types";

// Remote updates (from Supabase Realtime): never marked as pending, otherwise they'd be echoed back
export const createRemoteSlice: DrawingSlice<
  "syncDiagram" | "syncNode" | "syncEdge"
> = (set) => ({
  syncDiagram: (newDiagram) =>
    set((s) => {
      // Merge so fields the broadcast doesn't carry (ownerName, ownerAvatar) survive
      const merged: DiagramDTO = s.info
        ? { ...s.info, ...newDiagram }
        : newDiagram;
      // Keep fields with a local, not yet saved edit; the rest comes from the server
      const next =
        s.info && s.pending.diagram.size > 0
          ? { ...merged, ...pickSyncFields(s.info, s.pending.diagram) }
          : merged;
      // Skip echoes of our own saves
      if (s.info && jsonEqual(s.info, next)) return s;
      return { info: next };
    }),

  syncNode: (newNode, isDelete) =>
    set((s) => {
      if (isDelete) {
        s.pending.nodes.delete(newNode.id);
        // Edges attached to the removed node go with it
        const isAttached = (e: NodeRelationEdge) =>
          e.source === newNode.id || e.target === newNode.id;
        s.edges.filter(isAttached).forEach((e) => s.pending.edges.delete(e.id));
        return {
          nodes: s.nodes.filter((n) => n.id !== newNode.id),
          edges: s.edges.filter((e) => !isAttached(e)),
        };
      }
      const old = s.nodes.find((n) => n.id === newNode.id);
      if (old) {
        // Keep local unsaved/in-progress changes; skip echoes of our own saves
        if (s.pending.nodes.has(old.id) || old.dragging) return s;
        if (nodeEqual(old, newNode)) return s;
      }
      const { selected, ...newNodeData } = newNode;
      return {
        nodes: old
          ? s.nodes.map((n) =>
              n.id === newNode.id
                ? { selected: n.selected, ...newNodeData }
                : n,
            )
          : [...s.nodes, newNode],
      };
    }),

  syncEdge: (newEdge, isDelete) =>
    set((s) => {
      if (isDelete) {
        s.pending.edges.delete(newEdge.id);
        return { edges: s.edges.filter((e) => e.id !== newEdge.id) };
      }
      const old = s.edges.find((e) => e.id === newEdge.id);
      if (old) {
        if (s.pending.edges.has(old.id)) return s;
        if (edgeEqual(old, newEdge)) return s;
      }
      const { selected, ...newEdgeData } = newEdge;
      return {
        edges: old
          ? s.edges.map((e) =>
              e.id === newEdge.id
                ? { selected: e.selected, ...newEdgeData }
                : e,
            )
          : [...s.edges, newEdge],
      };
    }),
});
