import { DiagramDTO } from "@/src/types/model/DiagramData";
import {
  NodeRelationEdge,
  TableNodeData,
} from "@/src/types/model/ExtendedNodeEdge";
import type { StateCreator } from "zustand";
import type {
  DiagramType,
  LivePayload,
  PendingChanges,
  PendingSnapshot,
} from "./helpers";

export interface DrawingState {
  isFirstLoaded: boolean;
  loading: boolean;
  syncing: boolean;
  type: DiagramType;
  info: DiagramDTO | null;
  nodes: TableNodeData[];
  edges: NodeRelationEdge[];
  error?: string | any;
  locale: string;

  // Local changes not yet persisted. Mutated in place; `dirtyVersion` is the change signal.
  pending: PendingChanges;
  dirtyVersion: number;

  // Local changes not yet broadcast to other clients (includes position while dragging)
  live: PendingChanges;
  liveVersion: number;

  setType: (type: DiagramType) => void;
  reset: () => void;

  fetchDiagramData: (diagramId: string, isFirstLoad?: boolean) => Promise<void>;
  fetchNodeAndEdgeData: (diagramId: string) => Promise<void>;

  // Local updates (from the flow): tracked as pending changes
  updateDiagramData: (diagram: DiagramDTO) => Promise<void>;
  updateNodeData: (nodes: TableNodeData[]) => Promise<void>;
  updateEdgeData: (edges: NodeRelationEdge[]) => Promise<void>;

  // Remote updates (from Supabase Realtime): never marked as pending, otherwise they'd be echoed back
  syncDiagram: (diagram: DiagramDTO) => void;
  syncNode: (node: TableNodeData, isDelete: boolean) => void;
  syncEdge: (edge: NodeRelationEdge, isDelete: boolean) => void;

  hasPending: () => boolean;
  takePending: () => PendingSnapshot;
  takeLive: () => LivePayload;
  restorePending: (snapshot: PendingSnapshot) => void;
}

export type DrawingSlice<K extends keyof DrawingState> = StateCreator<
  DrawingState,
  [],
  [],
  Pick<DrawingState, K>
>;
