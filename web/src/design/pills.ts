// The one button (components/ui/button.tsx) under the names older call sites use.
import { buttonVariants } from "@/components/ui/button";

/** An ordinary action: Check, Add a rule, Copy, Discard. */
export const pill = buttonVariants({ variant: "secondary" });

/** An action that removes or deletes something. */
export const pillDanger = buttonVariants({ variant: "destructive" });

/** The main action of a block: Save changes, Set up helper. */
export const pillPrimary = buttonVariants();

/** A smaller button for the rows of a table. */
export const pillSmall = buttonVariants({ variant: "secondary", size: "sm" });
