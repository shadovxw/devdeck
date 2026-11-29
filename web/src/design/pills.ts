// The one button (components/ui/button.tsx) under the names older call sites use, and the
// fields that sit beside it at the same height.
import { buttonVariants } from "@/components/ui/button";

/** An ordinary action: Check, Add a rule, Copy, Discard. */
export const pill = buttonVariants({ variant: "secondary" });

/** An action that removes or deletes something. */
export const pillDanger = buttonVariants({ variant: "destructive" });

/** The main action of a block: Save changes, Set up helper. */
export const pillPrimary = buttonVariants();

/** A dropdown in a table: on --fill, no border. */
export const pillSelect = "h-8 w-full min-w-0 cursor-pointer bg-fill px-3 text-sm text-ink outline-none hover:bg-fill-hover";

/** The "add something" actions at the head of a block: a page can have several, so not the primary. */
export const squareAdd = pill;

/** A text field in a table or beside an action: the same look as the dropdowns. */
export const pillInput = "h-8 min-w-0 bg-fill px-3 text-base text-ink outline-none placeholder:text-ink-3 hover:bg-fill-hover";

/** A smaller button for the rows of a table. */
export const pillSmall = buttonVariants({ variant: "secondary", size: "sm" });
