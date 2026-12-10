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
