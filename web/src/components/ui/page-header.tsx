import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";

import { InTopBar } from "@/app/crumb-slot";
import { familyOf } from "@/app/nav";
import { menuNumber } from "@/pages/home/launch";
import { stagger } from "@/lib/motion";
import { FamilyTabs } from "@/design/FamilyTabs";
import { ScrambleTitle } from "@/design/ScrambleTitle";

type Props = {
  title: string;
  /** Group the page belongs to, shown before the title in the breadcrumb. */
  group: string;
  /** For a sub-page: the parent page, shown between the group and the title. */
  parent?: string;
  /** Where the parent crumb goes, so the way back is one click. */
  parentTo?: string;
  /** Buttons for the page, on the same line as the title, at the right. */
  actions?: ReactNode;
  /** One line under the title saying what the page is for. */
  description?: string;
  /** A status line under the title: dots, words and a mono uptime. */
  summary?: ReactNode;
};

/** Breadcrumb and the page title: all a page needs at the top. */
export function PageHeader({ title, group, parent: parentGiven, parentTo: parentToGiven, actions, description, summary }: Readonly<Props>) {
  // A page in a family (a tab of Stacks, of Databases…) shows its family's first page as its parent,
  // unless the page names one itself.
  const { pathname } = useLocation();
  const head = familyOf(pathname)?.[0];
  const inFamily = head !== undefined && head.path !== pathname;
  const parent = parentGiven ?? (inFamily ? head.label : undefined);
  const parentTo = parentToGiven ?? (inFamily ? head.path : undefined);
  const number = menuNumber(pathname);
  return (
    <header className="enter" style={stagger(0)}>
      <InTopBar>
      <nav aria-label="Breadcrumb" data-ui="crumbs" className="text-sm text-ink-3">
        {/* The page's number on Home's menu, which flies here when it is picked there. */}
        {number && (
          <span data-ui="crumb-index" aria-hidden className="me-3 inline-block">
            {number}
          </span>
        )}
        {[group, parent].filter(Boolean).map((crumb) => (
          <span key={crumb}>
            {crumb === parent && parentTo ? (
              <Link viewTransition to={parentTo} className="hover:text-ink hover:underline">
                {crumb}
              </Link>
            ) : (
              crumb
            )}
            <span className="mx-2" aria-hidden>
              /
            </span>
          </span>
        ))}
        <span data-ui="crumb-current">{title}</span>
      </nav>
      </InTopBar>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 data-ui="page-title" className="m-0 text-title font-semibold leading-[34px] tracking-[-0.025em] text-ink" aria-label={title}><ScrambleTitle text={title} /></h1>
        {actions}
      </div>
      {description && <p className="m-0 mt-1 max-w-[72ch] text-sm text-ink-3">{description}</p>}
      {summary && <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-base text-ink-2">{summary}</div>}
      <FamilyTabs />
    </header>
  );
}
