import { toEdgeDTO, toNodeDTO } from "@/src/utils/client";
import { useEffect } from "react";
import {
  HttpError,
  LatestRef,
  PERSIST_DEBOUNCE_MS,
  PERSIST_MAX_WAIT_MS,
  RETRY_DELAY_MS,
} from "./helpers";
import { useDrawingStore } from "./store";

// Debounced autosave: sends only what changed
export function useAutosave(latest: LatestRef) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let queue: Promise<void> = Promise.resolve();
    let failed = false;
    // When the oldest unsaved edit happened (for the max wait)
    let dirtySince: number | null = null;
    let disposed = false;

    // Never throws. Takes the snapshot synchronously, then sends it.
    const send = async (keepalive: boolean) => {
      dirtySince = null;
      const store = useDrawingStore.getState();
      const id = store.info?.diagram_oid;
      if (!id || !store.hasPending()) return;

      const snapshot = store.takePending();

      const patch = async (path: string, payload: unknown) => {
        const res = await fetch(`/api/data/${store.type}/${id}/${path}`, {
          method: "PATCH",
          keepalive,
          headers: {
            "Content-Type": "application/json",
            "accept-language": store.locale,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new HttpError(res.status);
      };

      const hasGraphChanges =
        snapshot.upsertNodes.length > 0 ||
        snapshot.upsertEdges.length > 0 ||
        snapshot.deleteNodeIds.length > 0 ||
        snapshot.deleteEdgeIds.length > 0;

      // Nodes/edges and diagram info are saved independently
      const [graphResult, diagramResult] = await Promise.allSettled([
        hasGraphChanges
          ? patch("updateDiagramNodesAndEdges", {
              upsertNodes: snapshot.upsertNodes.map(toNodeDTO),
              deleteNodeIds: snapshot.deleteNodeIds,
              upsertEdges: snapshot.upsertEdges.map(toEdgeDTO),
              deleteEdgeIds: snapshot.deleteEdgeIds,
            })
          : undefined,
        snapshot.diagram
          ? patch("updateDiagramInfo", snapshot.diagram)
          : undefined,
      ]);

      const graphFailed = graphResult.status === "rejected";
      const diagramFailed = diagramResult.status === "rejected";
      if (!graphFailed && !diagramFailed) {
        failed = false;
        return;
      }

      for (const r of [graphResult, diagramResult]) {
        if (r.status === "rejected") {
          console.error(`Error saving diagram ${id}:`, r.reason);
        }
      }
      if (disposed) return;

      // Rejected by the server (no access, invalid, gone): retrying can't help.
      // Drop the local edit and reload the server state instead.
      const isRejected = (r: PromiseSettledResult<unknown>) =>
        r.status === "rejected" &&
        r.reason instanceof HttpError &&
        [400, 401, 403, 404].includes(r.reason.status);
      const graphRejected = isRejected(graphResult);
      const diagramRejected = isRejected(diagramResult);
      const current = useDrawingStore.getState();
      if (graphRejected) void current.fetchNodeAndEdgeData(id);
      if (diagramRejected) void current.fetchDiagramData(id);
      if (graphRejected || diagramRejected) {
        latest.current.enqueueSnackbar(latest.current.t("updateFail"), {
          variant: "error",
        });
      }

      // Transient errors (network, 5xx): put the parts that failed back and retry
      const retryGraph = graphFailed && !graphRejected;
      const retryDiagram = diagramFailed && !diagramRejected;
      if (!retryGraph && !retryDiagram) return;

      current.restorePending({
        upsertNodes: retryGraph ? snapshot.upsertNodes : [],
        upsertEdges: retryGraph ? snapshot.upsertEdges : [],
        deleteNodeIds: retryGraph ? snapshot.deleteNodeIds : [],
        deleteEdgeIds: retryGraph ? snapshot.deleteEdgeIds : [],
        diagram: retryDiagram ? snapshot.diagram : null,
      });
      if (!failed) {
        failed = true;
        latest.current.enqueueSnackbar(latest.current.t("updateFail"), {
          variant: "error",
        });
      }
      schedule(RETRY_DELAY_MS);
    };

    // Requests run one after another so an older save can't overwrite a newer one
    function schedule(ms: number) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        queue = queue.then(() => send(false));
      }, ms);
    }

    const unsubscribe = useDrawingStore.subscribe((s, prev) => {
      if (s.dirtyVersion === prev.dirtyVersion) return;
      const now = Date.now();
      dirtySince ??= now;
      schedule(
        Math.min(
          PERSIST_DEBOUNCE_MS,
          Math.max(0, dirtySince + PERSIST_MAX_WAIT_MS - now),
        ),
      );
    });

    // Flush immediately when the tab is hidden or closed
    const flushNow = () => {
      clearTimeout(timer);
      void send(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flushNow);

    return () => {
      unsubscribe();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flushNow);
      void send(true); // flush what is left before leaving the page
      disposed = true;
      useDrawingStore.getState().reset();
    };
  }, []);
}
