"use client";

import { useRouter } from "@/src/i18n/navigation";
import { createClient } from "@/src/lib/supabase/client";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useSnackbar } from "notistack";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useAutosave } from "./drawing/useAutosave";
import { useRealtime } from "./drawing/useRealtime";
import { useDrawingStore } from "./drawing/store";

export * from "./drawing/store";
export * from "./drawing/hooks";
export type {
  DiagramType,
  LivePayload,
  PendingSnapshot,
} from "./drawing/helpers";

//#region Provider (side effects only: autosave + realtime)
export default function DrawingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = useSession();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Drawing");
  const { enqueueSnackbar } = useSnackbar();
  const supabase = useMemo(() => createClient(), []);

  const latest = useRef({
    t,
    enqueueSnackbar,
    router,
    userId: session.data?.user?.id,
  });
  useEffect(() => {
    latest.current = {
      t,
      enqueueSnackbar,
      router,
      userId: session.data?.user?.id,
    };
  });

  // Layout effects run before children's passive effects,
  // so the first fetch from a child already uses the right locale
  useLayoutEffect(() => {
    useDrawingStore.setState({ locale });
  }, [locale]);

  useAutosave(latest);
  useRealtime(supabase, latest);

  return <>{children}</>;
}
//#endregion
