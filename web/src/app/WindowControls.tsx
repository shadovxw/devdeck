import { Copy, Minus, Square, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useDesktopWindow } from "../lib/desktop";

/** Minimise, maximise and close, for devdeck's own window. Nothing in a browser, which has its own. */
export function WindowControls() {
  const win = useDesktopWindow();
  if (!win) return null;
  return (
    <div role="group" aria-label="Window" className="flex items-center gap-0.5">
      <Button variant="ghost" size="icon" onClick={win.minimise} title="Minimise" aria-label="Minimise">
        <Minus size={18} strokeWidth={1.7} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={win.toggleMaximise}
        title={win.maximised ? "Restore" : "Maximise"}
        aria-label={win.maximised ? "Restore" : "Maximise"}
      >
        {win.maximised ? <Copy size={15} strokeWidth={1.7} /> : <Square size={15} strokeWidth={1.7} />}
      </Button>
      <Button variant="ghost" size="icon" onClick={win.close} title="Close devdeck" aria-label="Close devdeck" className="hover:bg-critical hover:text-white">
        <X size={19} strokeWidth={1.7} />
      </Button>
    </div>
  );
}
