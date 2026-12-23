import { isValidElement, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router";
import remarkGfm from "remark-gfm";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CodeBlock } from "@/components/ui/code-block";
import { docLink } from "../../lib/docs";

/** The text inside a node, for copying a code block. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** A guide, as text with the app's own look. Raw HTML in a guide is not rendered. */
export default function Markdown({ text, ids }: Readonly<{ text: string; ids: string[] }>) {
  return (
    <div className="max-w-3xl text-base leading-6 text-ink-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h2 className="m-0 mb-3 text-2xl font-semibold leading-8 text-ink">{children}</h2>,
          h2: ({ children }) => <h3 className="m-0 mb-2 mt-8 text-lg font-semibold text-ink">{children}</h3>,
          h3: ({ children }) => <h4 className="m-0 mb-1.5 mt-5 text-base font-semibold text-ink">{children}</h4>,
          p: ({ children }) => <p className="m-0 my-3">{children}</p>,
          ul: ({ children }) => <ul className="my-3 ps-5">{children}</ul>,
          ol: ({ children }) => <ol className="my-3 ps-5">{children}</ol>,
          li: ({ children }) => <li className="my-1">{children}</li>,
          blockquote: ({ children }) => <blockquote className="m-0 my-3 bg-inset px-4 py-1 text-ink-2">{children}</blockquote>,
          hr: () => <hr className="my-6 h-px border-0 bg-line" />,
          strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
          pre: ({ children }) => (
            // The prompts and commands in a guide are made to be pasted.
            <CodeBlock code={textOf(children).replace(/\n$/, "")} className="my-3">
              {children}
            </CodeBlock>
          ),
          code: ({ children, className }: ComponentProps<"code">) =>
            className ? <code className={className}>{children}</code> : <code className="bg-fill px-1 py-px font-mono text-sm text-ink">{children}</code>,
          table: ({ children }) => (
            <div className="my-3">
              <Table aria-label="Table in this guide">{children}</Table>
            </div>
          ),
          thead: ({ children }) => <TableHeader>{children}</TableHeader>,
          tbody: ({ children }) => <TableBody>{children}</TableBody>,
          tr: ({ children }) => <TableRow>{children}</TableRow>,
          th: ({ children }) => <TableHead>{children}</TableHead>,
          td: ({ children }) => <TableCell className="align-top">{children}</TableCell>,
          a: ({ href, children }) => {
            const l = docLink(href, ids);
            if (l.kind === "doc") return <Link to={l.to} className="text-ink underline underline-offset-2">{children}</Link>;
            if (l.kind === "external") {
              return (
                <a href={l.href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2">
                  {children}
                </a>
              );
            }
            if (l.kind === "anchor") return <a href={l.href} className="text-ink underline underline-offset-2">{children}</a>;
            return <span>{children}</span>;
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

