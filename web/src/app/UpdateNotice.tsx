import { useEffect } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { Toaster } from "@/components/ui/sonner";

import { useUpdate } from "../lib/update";

const SHOWN_KEY = "devdeck.update.toasted";

function shown(): string | null {
  try {
    return localStorage.getItem(SHOWN_KEY);
  } catch {
    return null;
  }
}

function markShown(version: string): void {
  try {
    localStorage.setItem(SHOWN_KEY, version);
  } catch {
    // not kept: the toast may show again next time, which is harmless
  }
}

/** Whether a newer devdeck is out (for the Settings badge in the sidebar). */
export function useUpdateAvailable(): boolean {
  const { data } = useUpdate();
  return Boolean(data && !data.dev && data.available);
}

/**
 * The toast that says a newer devdeck is out, once per version (this browser remembers which
 * versions it has shown). "View" opens Settings → About, where the update is installed. The
 * toasts are drawn by components/ui/sonner.tsx.
 */
export function UpdateNotice() {
  const { data } = useUpdate();
  const navigate = useNavigate();
  const latest = data && !data.dev && data.available ? data.latest : undefined;

  useEffect(() => {
    if (!latest || shown() === latest) return;
    markShown(latest);
    toast(`devdeck ${latest} is available`, {
      id: "update",
      description: "Install it from Settings → About.",
      duration: 12_000,
      action: { label: "View", onClick: () => navigate("/settings#about", { viewTransition: true }) },
    });
  }, [latest, navigate]);

  return (
    <Toaster />
  );
}
