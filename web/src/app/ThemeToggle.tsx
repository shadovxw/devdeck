import { Moon, Sun } from "lucide-react";

import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { switchMode } from "../lib/switch-mode";
import { activeTheme, schemeOf, useTheme } from "../theme/store";

/** Light or dark, from the sidebar's icon row: the icon is the mode you would switch to. */
export function ThemeToggle() {
  const dark = useTheme((s) => schemeOf(activeTheme(s)) === "dark");
  const next = dark ? "light" : "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={label}
        aria-label={label}
        className="relative isolate size-8 justify-center p-0 [&>svg]:size-[17px]"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          switchMode(next, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
        }}
      >
        {dark ? <Sun strokeWidth={1.7} /> : <Moon strokeWidth={1.7} />}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
