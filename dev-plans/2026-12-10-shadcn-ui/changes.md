# Changes: shadcn UI

- Added every shadcn component with the CLI. The 15 existing ui files were kept as they were.
  `react-day-picker` stays on v7 for the tracker, so `calendar.tsx` was removed.
- `Panel` → `Card` (`components/ui/card.tsx`, six pages). `design/Panel.tsx` deleted.
- `Segmented` → `ToggleGroup` (`components/ui/toggle-group.tsx`; Appearance, About, Images and
  Workspace edit). `design/Segmented.tsx` deleted. Items are `radio` in a `radiogroup`, so the
  tests look them up that way.
- Removed the full-page scanline overlay (`design/looks.css`).
- Removed the dot grid and particles from every page except Home: `World` is no longer mounted in
  `app/Shell.tsx` and the page's CSS dot grid is gone.
- `Tabs` → `Tabs`, `TabsList`, `TabsTrigger` (`components/ui/tabs.tsx`, Radix; Hosts, Logs and
  Feature pages). The accent line still slides (`SlidingMark`) and the look is the `data-ui="tab"`
  CSS in `looks.css`, now keyed on `data-state="active"`. Tabs open on mouse down and when focus
  moves, as Radix does. `design/Tabs.tsx` deleted; its test moved to `components/ui/tabs.test.tsx`.
- `FamilyTabs` is built on the same parts. Each tab is still a `NavLink` (`asChild`), so it keeps its
  `href` and the page changes on click or Enter; the roles are now `tab` in a `tablist`.
