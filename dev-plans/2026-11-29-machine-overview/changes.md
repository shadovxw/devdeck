# Changes: Overview shows this computer

## 2026-11-29

- **Server:** new `internal/usage` (machine and Docker readings) and `internal/api/usage.go` (the two GET routes). New dependency `github.com/shirou/gopsutil/v4`, which the main plan names, so the same readings should work on Linux.
- **Page:** `pages/OverviewPage.tsx` rewritten; graphs in `pages/overview/charts.tsx`, loaded when the page opens; readings and their history in `lib/system.ts`.
- **shadcn chart:** added `components/ui/chart.tsx` (adds `recharts`). Two changes to the copied file: it uses the project's own `cn` (the CLI also added a `cn` package and an unused `card.tsx`, both removed), and its colour style is a text child instead of `dangerouslySetInnerHTML`, so the security scan has nothing to flag.
- **Removed:** the stacks dashboard (`NeonHome`, `NeonEmptyOverview`, `ProblemRow`, their styles and tests) and the Resources nav entry. `StopAll` moved to `pages/home/StopAll.tsx`; `greeting` and `shortDate` moved into `Launcher.tsx`, their only user.
- **Kept, now unused by the app:** `SectionHeader` and `StageRail` (shared design pieces with their own tests), and the orb's `resources` variant.
- **Checked:** Go tests and a Linux build of `internal/usage`; web build, tests and lint. In the browser with a throwaway server: dark, light and phone width; memory, threads and disk matched what Windows reports.
- **Not checked:** real Docker readings, because Docker wasn't running. Their layout was checked with made-up data, and the WSL memory line only through its parser's tests.
