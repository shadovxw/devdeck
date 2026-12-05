import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** What Copy puts on the clipboard. */
  code: string;
  /** What is shown, when it is more than the plain text. */
  children?: ReactNode;
  /** A mono label above the block ("Example · workspace.yaml"). */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * A block of code made to be pasted (design/pieces.css, data-ui="code"): a Copy button at the
 * top right, and long lines scroll sideways inside it, fading at the right edge while there is
 * more to see.
 */
export function CodeBlock({ code, children, label, className, style }: Readonly<Props>) {
  const [copied, setCopied] = useState(false);
  const [more, setMore] = useState(false);
  const pre = useRef<HTMLPreElement>(null);

  const measure = useCallback(() => {
    const el = pre.current;
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
  }, []);
  useEffect(() => {
    const el = pre.current;
    if (!el) return;
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [measure, code]);

  const copy = () => {
    // Clipboard access can be refused; the text stays selectable either way.
    navigator.clipboard
      ?.writeText(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined);
  };

  return (
    <figure data-ui="code" className={cn("m-0 min-w-0", className)} style={style}>
      {label && <figcaption data-ui="code-label">{label}</figcaption>}
      <div data-ui="code-frame">
        {/* While it scrolls, it takes focus, so the arrow keys can scroll it. */}
        <pre ref={pre} onScroll={measure} data-more={more || undefined} tabIndex={more ? 0 : undefined}>
          {children ?? code}
        </pre>
        <Button variant="ghost" size="sm" data-ui="code-copy" onClick={copy} aria-label={copied ? "Copied" : "Copy this block"}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </figure>
  );
}
