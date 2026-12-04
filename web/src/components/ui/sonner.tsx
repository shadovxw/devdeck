import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * The app's one toast stack (shadcn's sonner wrapper). Drawn flat and square from the theme's tokens,
 * so every theme reaches it; there is no light/dark prop, the tokens already follow the theme.
 * Mounted once, in app/UpdateNotice.tsx. Call `toast(...)` from "sonner" anywhere.
 */
const Toaster = ({ toastOptions, ...props }: ToasterProps) => (
  <Sonner
    position="bottom-right"
    className="toaster group"
    icons={{
      success: <CircleCheckIcon className="size-4 text-good" />,
      info: <InfoIcon className="size-4 text-primary" />,
      warning: <TriangleAlertIcon className="size-4 text-warning" />,
      error: <OctagonXIcon className="size-4 text-critical" />,
      loading: <Loader2Icon className="size-4 animate-spin" />,
    }}
    toastOptions={{
      unstyled: true,
      ...toastOptions,
      classNames: {
        toast: "flex w-[356px] items-start gap-3 bg-surface-float p-3.5 text-[13px] text-ink shadow-[var(--shadow-float)]",
        title: "font-medium text-ink",
        description: "mt-0.5 text-ink-3",
        actionButton: "ms-auto shrink-0 font-semibold text-link hover:underline",
        ...toastOptions?.classNames,
      },
    }}
    {...props}
  />
);

export { Toaster };
