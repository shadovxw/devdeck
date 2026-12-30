import { Play } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useDemo } from "../../lib/queries";
import { failedChecks } from "../../lib/refusal";
import { PAUSED_TITLE } from "../../lib/server-link";
import { useWritesPaused } from "../../lib/use-server-link";

/** The web service's address in internal/demo/files/dev.yaml. */
const SHOP = "http://127.0.0.1:8310";

/** Makes and starts devdeck's sample project, then opens it. It needs nothing installed. */
export function TryDemo({ onReady }: Readonly<{ onReady: (id: string) => void }>) {
  const demo = useDemo();
  const paused = useWritesPaused();
  const start = () =>
    demo.mutate(undefined, {
      onSuccess: ({ id, refused }) => {
        if (refused) {
          const why = failedChecks(refused)[0];
          toast.error("Can’t start the demo", { id: "run-error", description: why ? `${why.title}. ${why.detail ?? ""}` : refused.message, duration: 20_000 });
        } else {
          toast.success("The demo is running", {
            id: "demo",
            duration: 20_000,
            description: (
              <>
                <a href={SHOP} target="_blank" rel="noreferrer" className="text-accent underline">
                  Open the shop
                </a>{" "}
                and place an order, then follow it in Logs.
              </>
            ),
          });
        }
        onReady(id);
      },
      onError: (e) => toast.error(e.message, { id: "run-error", duration: 10_000 }),
    });
  return (
    <Button variant="secondary" onClick={start} disabled={paused || demo.isPending} title={paused ? PAUSED_TITLE : "A small shop with a page, an API and a worker. It needs no Docker and no account."}>
      <Play size={15} aria-hidden />
      {demo.isPending ? "Starting…" : "Try the demo"}
    </Button>
  );
}
