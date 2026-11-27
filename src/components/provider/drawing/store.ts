import { routing } from "@/src/i18n/routing";
import { create } from "zustand";
import { createPending, DiagramType } from "./helpers";
import { createFetchSlice } from "./slices/fetchSlice";
import { createLocalSlice } from "./slices/localSlice";
import { createPendingSlice } from "./slices/pendingSlice";
import { createRemoteSlice } from "./slices/remoteSlice";
import type { DrawingState } from "./types";

const initialData = {
  isFirstLoaded: false,
  loading: false,
  syncing: false,
  type: "erd" as DiagramType,
  info: null as DrawingState["info"],
  nodes: [] as DrawingState["nodes"],
  edges: [] as DrawingState["edges"],
  error: null as string | any,
};

export const useDrawingStore = create<DrawingState>((set, ...a) => ({
  ...initialData,
  locale: routing.defaultLocale,
  pending: createPending(),
  dirtyVersion: 0,
  live: createPending(),
  liveVersion: 0,

  // Set type of diagram
  setType: (type) => set({ ...initialData, type }),

  // Keeps `locale` and the monotonic versions untouched
  reset: () =>
    set({ ...initialData, pending: createPending(), live: createPending() }),

  ...createFetchSlice(set, ...a),
  ...createLocalSlice(set, ...a),
  ...createRemoteSlice(set, ...a),
  ...createPendingSlice(set, ...a),
}));
