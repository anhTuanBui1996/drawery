import { createClient, RowChangePayload } from "@/src/lib/supabase/client";
import { DiagramRow } from "@/src/types/data/DiagramRow";
import { DiagramDTO } from "@/src/types/model/DiagramData";
import {
  NodeRelationEdge,
  TableNodeData,
} from "@/src/types/model/ExtendedNodeEdge";
import {
  toNodeDTO,
  toNodeRelationEdge,
  toTableNodeData,
} from "@/src/utils/client";
import {
  isUuid,
  toDiagramDTO as toDiagramDTOFromRow,
} from "@/src/utils/server";
import { useParams, usePathname } from "next/navigation";
import { useEffect } from "react";
import { LatestRef, LIVE_THROTTLE_MS, LivePayload } from "./helpers";
import { useDrawingStore } from "./store";

// Realtime: apply remote changes
export function useRealtime(
  supabase: ReturnType<typeof createClient>,
  latest: LatestRef,
) {
  // Each diagram has its own private topic, fed by the DB triggers in
  // supabase/migrations (realtime.broadcast_changes)
  const pathname = usePathname();
  const routeParams = useParams<{ id?: string }>();
  const diagramId =
    pathname.includes("/drawing/") && isUuid(routeParams.id)
      ? routeParams.id
      : undefined;

  useEffect(() => {
    if (!diagramId) return;

    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let subscribed = false;
    let liveTimer: ReturnType<typeof setTimeout> | undefined;

    // Sends local edits to the other clients right away (throttled). Not saved
    // to the DB here: that is the autosave's job.
    const sendLive = () => {
      liveTimer = undefined;
      const payload = useDrawingStore.getState().takeLive();
      if (!subscribed || !channel) return;
      if (
        !payload.diagram &&
        payload.nodes.length === 0 &&
        payload.edges.length === 0 &&
        payload.deleteNodeIds.length === 0 &&
        payload.deleteEdgeIds.length === 0
      ) {
        return;
      }
      void channel.send({ type: "broadcast", event: "live", payload });
    };
    const unsubscribeLive = useDrawingStore.subscribe((s, prev) => {
      if (s.liveVersion !== prev.liveVersion && !liveTimer) {
        liveTimer = setTimeout(sendLive, LIVE_THROTTLE_MS);
      }
    });

    // The private channel is authorized by a short-lived JWT minted from the
    // next-auth session; renew it before it expires
    const refreshToken = async () => {
      const res = await fetch("/api/realtime/token", { cache: "no-store" });
      const { token, expiresIn } = await res.json();
      if (!res.ok || !token) throw new Error("Cannot get realtime token");
      await supabase.realtime.setAuth(token);
      if (disposed) return;
      refreshTimer = setTimeout(
        () =>
          refreshToken().catch((e) =>
            console.error("Realtime token refresh failed:", e),
          ),
        expiresIn * 0.8 * 1000,
      );
    };

    const start = async () => {
      try {
        await refreshToken();
      } catch (e) {
        console.error("Realtime auth failed:", e);
        return;
      }
      if (disposed) return;

      channel = supabase.channel(`diagram:${diagramId}`, {
        config: { private: true },
      });

      channel
        .on(
          "broadcast",
          { event: "diagram_changed" },
          ({ payload }: { payload: RowChangePayload<DiagramRow> }) => {
            const is_deleted = payload.operation === "DELETE";
            const row = is_deleted ? payload.old_record : payload.record;
            if (!row) return;
            const diagramDTO: DiagramDTO = toDiagramDTOFromRow(row);
            diagramDTO.isOwned = diagramDTO.owner_oid === latest.current.userId;
            useDrawingStore.getState().syncDiagram(diagramDTO);
            if (is_deleted) {
              latest.current.enqueueSnackbar(
                latest.current.t("diagramDeletedAndRedirectToDashboard"),
                { variant: "error" },
              );
              latest.current.router.push("/dashboard");
            }
          },
        )
        .on(
          "broadcast",
          { event: "live" },
          ({ payload }: { payload: LivePayload }) => {
            const store = useDrawingStore.getState();
            if (payload.diagram && store.info) {
              store.syncDiagram(payload.diagram as DiagramDTO);
            }
            for (const id of payload.deleteNodeIds ?? []) {
              store.syncNode({ id } as TableNodeData, true);
            }
            for (const node of payload.nodes ?? []) {
              store.syncNode(toTableNodeData(node), false);
            }
            // Read nodes after they were applied, not from a stale closure
            const nodeDTOs = useDrawingStore.getState().nodes.map(toNodeDTO);
            for (const id of payload.deleteEdgeIds ?? []) {
              store.syncEdge({ id } as NodeRelationEdge, true);
            }
            for (const edge of payload.edges ?? []) {
              store.syncEdge(toNodeRelationEdge(edge, nodeDTOs), false);
            }
          },
        )
        .subscribe((status, error) => {
          if (status === "SUBSCRIBED") {
            subscribed = true;
            console.log("Successful subscribing to Supabase Broadcast");
          } else {
            subscribed = false;
            console.error("Error subscribing to Supabase channel:", error);
          }
        });
    };

    void start();

    return () => {
      disposed = true;
      unsubscribeLive();
      clearTimeout(liveTimer);
      clearTimeout(refreshTimer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [supabase, diagramId]);
}
