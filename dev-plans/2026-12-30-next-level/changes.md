# Changes: next level

## PR 1: a single repo, and Run that always shows

- **Scan** (`internal/workspace/scan.go`): picking a folder that is itself a repo gives a draft with
  that one repo, instead of an error. The root is the folder around it, so devdeck's
  `.code-workspace` file stays out of the repo (plan §3.3). Repos inside the picked one are not
  listed. A repo that is a whole drive is still refused, since nothing is around it.
- **Home folder as the root** (`web/src/lib/new-project.ts`): a repo directly in the home folder has
  the root `~`. The scan writes it quoted, because a bare `~` means "nothing" in YAML; the form now
  reads and writes the quotes. Scanning the home folder itself had the same bug.
- **Run** (`ProjectDock.tsx`): with no stack the icon stays, reads "Set up how it runs" and is a tab
  that opens the Run tab. With a stack it is the Run button, as before.
- **Empty state** (`ProjectRun.tsx`): "No stacks yet" holds the Add button, and the row above it is
  hidden until there is a stack, so there is one button and not two. An example with no stacks says
  so and offers nothing.

Not in this PR: detection, and any change to the YAML editor.
