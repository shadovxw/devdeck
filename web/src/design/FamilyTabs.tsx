import { NavLink, useLocation } from "react-router";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { familyOf } from "../app/nav";

/**
 * The tabs of a page's family (nav.ts FAMILIES), such as Databases · Migrations · SQL console.
 * The sidebar lists only the family's first page; these tabs reach the rest. They are links, so
 * the page changes on click or Enter. A page that isn't built yet is a dimmed tab that says which
 * phase brings it. Nothing for a page with no family.
 */
export function FamilyTabs() {
  const { pathname } = useLocation();
  const family = familyOf(pathname);
  if (!family) return null;
  return (
    // One id for the family, so the line slides as you go from one of its pages to another.
    <Tabs value={pathname} markId={`family-${family[0].path}`} className="mt-5">
      <TabsList data-ui="family-tabs" aria-label={`${family[0].label} pages`} className="flex-wrap gap-x-6 gap-y-2">
        {family.map((item) => {
          const label = item.tab ?? item.label;
          if (!item.built) {
            return (
              <TabsTrigger key={item.path} value={item.path} disabled title={`Comes in ${item.phase}`}>
                {label}
              </TabsTrigger>
            );
          }
          return (
            <TabsTrigger key={item.path} value={item.path} asChild>
              <NavLink to={item.path} end viewTransition>
                {label}
              </NavLink>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
