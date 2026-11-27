import type { useRouter } from "@/src/i18n/navigation";
import { DiagramDTO, EdgeDTO, NodeDTO } from "@/src/types/model/DiagramData";
import {
  NodeRelationEdge,
  TableNodeData,
} from "@/src/types/model/ExtendedNodeEdge";
import type { useTranslations } from "next-intl";
import type { useSnackbar } from "notistack";
import type { RefObject } from "react";

// Always-fresh references for long-lived callbacks (avoids stale closures)
export type LatestRef = RefObject<{
  t: ReturnType<typeof useTranslations<"Drawing">>;
  enqueueSnackbar: ReturnType<typeof useSnackbar>["enqueueSnackbar"];
  router: ReturnType<typeof useRouter>;
  userId?: string;
}>;

// Edits are sent to other clients immediately (Broadcast) and saved to the DB after this idle time,
// or at the latest PERSIST_MAX_WAIT_MS after the first unsaved edit (so nonstop editing still saves)
export const PERSIST_DEBOUNCE_MS = 3000;
export const PERSIST_MAX_WAIT_MS = 30000;
export const LIVE_THROTTLE_MS = 80;
export const RETRY_DELAY_MS = 5000;

// Diagram fields that are persisted and synced in realtime.
// Only the fields that actually changed are sent (the server enforces who may change what).
export const DIAGRAM_SYNC_FIELDS = [
  "title",
  "isPrivate",
  "providerName",
  "shares",
] as const;
export type DiagramSyncField = (typeof DIAGRAM_SYNC_FIELDS)[number];
export type DiagramSyncPatch = Partial<Pick<DiagramDTO, DiagramSyncField>>;
export type DiagramType = "erd" | "dfd";

export class HttpError extends Error {
  status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

export interface PendingChanges {
  nodes: Set<string>;
  edges: Set<string>;
  deletedNodes: Set<string>;
  deletedEdges: Set<string>;
  // Names of diagram fields edited locally and not yet saved
  diagram: Set<DiagramSyncField>;
}

// What is sent to other clients while editing (flow ids, not DB ids)
export interface LivePayload {
  nodes: NodeDTO[];
  edges: EdgeDTO[];
  deleteNodeIds: string[];
  deleteEdgeIds: string[];
  diagram: DiagramSyncPatch | null;
}

export interface PendingSnapshot {
  upsertNodes: TableNodeData[];
  upsertEdges: NodeRelationEdge[];
  deleteNodeIds: string[];
  deleteEdgeIds: string[];
  diagram: DiagramSyncPatch | null;
}
//#region Helpers
export const createPending = (): PendingChanges => ({
  nodes: new Set(),
  edges: new Set(),
  deletedNodes: new Set(),
  deletedEdges: new Set(),
  diagram: new Set(),
});

export const jsonEqual = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

// Compared by value: `shares` is an array and may be a new reference with the same content
export const changedSyncFields = (
  a: DiagramDTO,
  b: DiagramDTO,
): DiagramSyncField[] =>
  DIAGRAM_SYNC_FIELDS.filter((f) => !jsonEqual(a[f], b[f]));

export const pickSyncFields = (
  d: DiagramDTO,
  fields: Iterable<DiagramSyncField>,
): DiagramSyncPatch =>
  Object.fromEntries([...fields].map((f) => [f, d[f]])) as DiagramSyncPatch;

// What counts as a persistable node change.
// Add fields here if your NodeDTO also stores width/height, etc.
export const nodeChanged = (a: TableNodeData, b: TableNodeData) =>
  a.data !== b.data ||
  a.type !== b.type ||
  // While dragging, ignore position; persist once when the drag ends
  (!b.dragging &&
    (a.position.x !== b.position.x ||
      a.position.y !== b.position.y ||
      !!a.dragging));

// For live broadcast, position counts even while dragging
export const nodeLiveChanged = (a: TableNodeData, b: TableNodeData) =>
  a.data !== b.data ||
  a.type !== b.type ||
  a.position.x !== b.position.x ||
  a.position.y !== b.position.y;

export const edgeChanged = (a: NodeRelationEdge, b: NodeRelationEdge) =>
  a.source !== b.source ||
  a.target !== b.target ||
  a.sourceHandle !== b.sourceHandle ||
  a.targetHandle !== b.targetHandle ||
  a.type !== b.type ||
  a.data !== b.data;

export const nodeEqual = (a: TableNodeData, b: TableNodeData) =>
  a.type === b.type &&
  a.position.x === b.position.x &&
  a.position.y === b.position.y &&
  jsonEqual(a.data, b.data);

export const edgeEqual = (a: NodeRelationEdge, b: NodeRelationEdge) =>
  a.source === b.source &&
  a.target === b.target &&
  a.sourceHandle === b.sourceHandle &&
  a.targetHandle === b.targetHandle &&
  a.type === b.type &&
  jsonEqual(a.data, b.data);

// Compare prev/next lists by id and record what must be persisted.
// Returns true if anything was recorded.
export function trackChanges<T extends { id: string }>(
  prev: T[],
  next: T[],
  changed: (a: T, b: T) => boolean,
  dirty: Set<string>,
  deleted: Set<string>,
): boolean {
  const prevMap = new Map(prev.map((x) => [x.id, x]));
  const nextIds = new Set<string>();
  let touched = false;

  for (const item of next) {
    nextIds.add(item.id);
    const old = prevMap.get(item.id);
    if (!old || changed(old, item)) {
      dirty.add(item.id);
      deleted.delete(item.id);
      touched = true;
    }
  }
  for (const old of prev) {
    if (!nextIds.has(old.id)) {
      dirty.delete(old.id);
      deleted.add(old.id);
      touched = true;
    }
  }
  return touched;
}

export const clearPending = (p: PendingChanges) => {
  p.nodes.clear();
  p.edges.clear();
  p.deletedNodes.clear();
  p.deletedEdges.clear();
  p.diagram.clear();
};
