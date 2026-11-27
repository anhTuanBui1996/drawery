import { toEdgeDTO, toNodeDTO } from "@/src/utils/client";
import {
  clearPending,
  DiagramSyncField,
  LivePayload,
  PendingSnapshot,
  pickSyncFields,
} from "../helpers";
import type { DrawingSlice } from "../types";

// Persistence bookkeeping
export const createPendingSlice: DrawingSlice<
  "hasPending" | "takePending" | "takeLive" | "restorePending"
> = (_set, get) => ({
  hasPending: () => {
    const { pending: p } = get();
    return (
      p.nodes.size > 0 ||
      p.edges.size > 0 ||
      p.deletedNodes.size > 0 ||
      p.deletedEdges.size > 0 ||
      p.diagram.size > 0
    );
  },

  // Returns what must be saved and clears the pending sets
  takePending: () => {
    const { nodes, edges, info, pending: p } = get();
    const snapshot: PendingSnapshot = {
      diagram:
        p.diagram.size > 0 && info ? pickSyncFields(info, p.diagram) : null,
      upsertNodes: nodes.filter((n) => p.nodes.has(n.id)),
      upsertEdges: edges.filter((e) => p.edges.has(e.id)),
      deleteNodeIds: [...p.deletedNodes],
      deleteEdgeIds: [...p.deletedEdges],
    };
    clearPending(p);
    return snapshot;
  },

  // Returns what must be broadcast to other clients and clears the live sets
  takeLive: () => {
    const { nodes, edges, info, live: l } = get();
    const payload: LivePayload = {
      diagram:
        l.diagram.size > 0 && info ? pickSyncFields(info, l.diagram) : null,
      nodes: nodes.filter((n) => l.nodes.has(n.id)).map(toNodeDTO),
      edges: edges.filter((e) => l.edges.has(e.id)).map(toEdgeDTO),
      deleteNodeIds: [...l.deletedNodes],
      deleteEdgeIds: [...l.deletedEdges],
    };
    clearPending(l);
    return payload;
  },

  // Put a failed snapshot back (silently, no version bump: the caller schedules the retry)
  restorePending: (snapshot) => {
    const { nodes, edges, pending: p } = get();
    const nodeIds = new Set(nodes.map((n) => n.id));
    const edgeIds = new Set(edges.map((e) => e.id));
    if (snapshot.diagram && get().info) {
      for (const f of Object.keys(snapshot.diagram) as DiagramSyncField[]) {
        p.diagram.add(f);
      }
    }
    for (const n of snapshot.upsertNodes) {
      if (nodeIds.has(n.id) && !p.deletedNodes.has(n.id)) p.nodes.add(n.id);
    }
    for (const e of snapshot.upsertEdges) {
      if (edgeIds.has(e.id) && !p.deletedEdges.has(e.id)) p.edges.add(e.id);
    }
    for (const id of snapshot.deleteNodeIds) {
      if (!nodeIds.has(id)) p.deletedNodes.add(id);
    }
    for (const id of snapshot.deleteEdgeIds) {
      if (!edgeIds.has(id)) p.deletedEdges.add(id);
    }
  },
});
