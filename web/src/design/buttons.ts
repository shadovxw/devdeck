// The one button (components/ui/button.tsx) as a class name, for links and older call sites.
import { buttonVariants } from "@/components/ui/button";

/** The button for a view's main next step: one per view. */
export const primaryButton = buttonVariants();

/** The quieter button beside it. */
export const quietButton = buttonVariants({ variant: "secondary" });
