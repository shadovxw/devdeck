import { Square } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useStopStack } from "../../lib/queries";
import { PAUSED_TITLE } from "../../lib/server-link";
import type { RunStatus } from "../../lib/types";
import { useWritesPaused } from "../../lib/use-server-link";

/** Stops every running stack. The first click asks; a second one within 3 seconds does it. */
export function StopAll({ runs }: Readonly<{ runs: RunStatus[] }>) {
  const stop = useStopStack();
  const [sure, setSure] = useState(false);
  const paused = useWritesPaused();
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(timer);
  }, [sure]);
  return (
    <Button
      variant="secondary"
      disabled={paused}
      title={paused ? PAUSED_TITLE : undefined}
      onClick={() => {
        if (!sure) return setSure(true);
        setSure(false);
        for (const r of runs) stop.mutate({ workspace: r.workspace, stack: r.stack });
      }}
    >
      <Square aria-hidden />
      {sure ? "Confirm stop all?" : "Stop all"}
    </Button>
  );
}
