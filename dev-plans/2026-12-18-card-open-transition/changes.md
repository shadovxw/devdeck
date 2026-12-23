# Changes: a card opens into the project page

**Finding.** The shared-element morph already existed (`lib/carry-card.ts`, `design/motion.css`, commit `baced3c`): the clicked card carries `view-transition-name: project-card`. But the page took the name on `[data-ui="project-body"]`, the section below the header, so the card grew into only part of the page and the header just appeared. The plan's step 1 (naming) was already done; no `flushSync` or new helper was needed, `carryCard` sets the name before `navigate`.

**Changed**
- `design/motion.css`: the name now goes to `[data-ui="project-page"]` (header and body), (later replaced by the panel below).
- `pages/ProjectPage.tsx`: the loading skeleton is `data-ui="project-page"` too, so the morph also works before the project has loaded.

**Kept from the plan:** page area only (sidebar and top bar stay put), Effects Full only, reduced motion and keyboard-driven changes cut, 320 ms (`--dur-move`) with `--ease-out`.

**Checked:** in the browser the `project-card` group now appears and animates (it did not before); `carry-card` and workspaces tests pass (84). `tsc` reports only missing-module errors in untouched `components/ui` files.

## Back, and matching the transitions mockup

Compared with the mockup page (`127.0.0.1:8765`, Projects tab): an empty panel runs from the card's rectangle to the stage (460 ms, `cubic-bezier(.2,.8,.2,1)`), the card is hidden at once, and only when the panel has landed the content rises in (10 px and a fade); Back shrinks the panel with its content clipped, not scaled (380 ms). Our first version crossfaded two stretched snapshots, so the page content showed mid-resize.

- `lib/carry-card.ts`: `leaveProject(id)` (called as the project page unmounts) and `landCard()` (called as the Projects cards render). The card that was just left takes the name for the one change, and `data-project-close` marks the direction. Expires after 1 s; Effects Full only. Tests added.
- `design/motion.css`: the project page always carries `project-card` (Effects Full). While `data-project-open` / `data-project-close` is set, the transition group is a transparent panel (`overflow: clip`, no fill, so the wallpaper shows through) and both pictures keep their own size (`object-fit: none`, top left). Opening: the card picture fades out in `--dur-instant`; the page picture is hidden until the panel lands, then `project-land` (rise 10 px + fade). Back: the page picture stays, the card fades in over the last `--dur-instant`. With no card on the other side (sidebar link, reload) the page falls back to the page change's drop and arrive (`:only-child`).
- `design/tokens.css`: `--dur-open` 460 ms and `--dur-close` 380 ms, zero with reduced motion.
- `WorkspaceCards.tsx`, `ProjectPage.tsx`: the two calls; the loading skeleton is `data-ui="project-page"` too.

**Checked** in the browser, sampling the pseudo-elements at real speed. Open: the panel grows 201x292 to 1400x1046 in about 460 ms, the card is gone by about 250 ms, the page rises in from about 560 ms and settles by 930 ms. Back: 1400x1046 to 202x292 over about 380 ms, the card appears at the end. `src/lib` tests pass (257).

**Differences from the mockup, on purpose:** the panel is the page area, not the whole window; it has no fill, so the wallpaper shows through, where the mockup's is solid blue.

**Canvas:** the Overview canvas (`[data-ui="flow-canvas"]` in `design/pieces.css`) no longer paints its own background (a faint radial glow over `--bg`); it is transparent, so the wallpaper shows through and the page change has no dark rectangle.

**Glass (replaces "no fill" above):** the project page is one glass card at rest (`design/pieces.css`, `[data-ui="project-page"]`): the Overview's black-tinted gradient, blur and saturate, 16 px corners like the Projects cards, `--sp-5` padding, the black shadow with Effects on. The transition panel is the same glass (`design/motion.css`): blur and shadow on it all the way, a black tint while it grows that hands over to the page's own as it lands (a second animation, `project-glass-off`, appended after the browser's own `-ua-view-transition-group-anim-project-card`). Back keeps the blur and shrinks the glass page into the card. Checked by sampling: open 201x292 to 1400x1046 with the tint fading in the landing; back 1400x1046 to 201x292 with blur throughout.

**Every card:** the name is now put on the card by a temporary style rule keyed by project id (`lib/carry-card.ts`, `nameCard`), not by a style on the element. The fan re-creates a card's element as it lays out (cards in the later positions), which wiped the name on Back for `ring-north`, `ring-south` and `ring-west`. Checked: all 8 demo cards run 460 ms open and 380 ms back, and no rule is left behind.

**Cards cut down:** a Projects card at rest shows only its picture and its name (with the state's dot); the PRJ number and folder, the state text, the Example tag and the "N repos · N run modes" line are gone from it (`WorkspaceCards.tsx`). The state is in the button's title (`Open <name>: <state>`). The hover sheet is kept: on hover the card still opens up with the description, repos by type and totals.

**Buttons:** the primary button is a plain rectangle (`design/buttons.css`); its cut top-right and bottom-left corners were the only cut buttons (the other variants were already rectangles).

**Square corners:** the Projects cards (`pieces.css`, `project-card`), the project page's glass and the transition panel have `border-radius: 0`, so the card and the page it grows into match and agree with the Overview cards.

**Run mode menu:** hovering the Run icon in the project's top bar drops down a shadcn hover card (`components/ui/hover-card.tsx`) listing the run modes; picking one (ticked) sets the mode for that project (`lib/run-mode.ts`) and the Overview canvas draws it. Run still starts the mode (or Stop stops the one running). The "Showing" select that sat at the top left of the canvas is gone. `defaultMode` takes the pick: running, else picked, else the file's default, else the first (table test).

## Light mode and no custom themes (Appearance)

- **Two built-in themes** (`theme/builtins.ts`): `neon`, named **Default** (dark; the colours of the old "Portfolio Neon" custom theme, cyan on near-black, on Paper Dark's rules so the orb follows it) and `neon-light`, **Default light** (Paper's rules, the same cyan deepened to #0e7490, page #ffffff). `SHIPPED` maps light and dark to them; Cyber stays only as a base for old themes.
- **Custom themes off** (`theme/store.ts`, `CUSTOM_THEMES`, from `VITE_CUSTOM_THEMES`; the tests turn it on): the saved ones are not read or synced, and the store code is kept. **Settings → Appearance** is Mode (Light, Dark), Effects and Reduce motion; the gallery, editor, colour rows and preview are deleted (in git history).
- **Always applied:** the default theme's tokens are now set on the page like any other (before, plain Cyber was what `tokens.css` showed). The page gets `data-scheme="light"|"dark"` (the store and the boot script in `index.html`).
- **Light look** (`design/pieces.css`, `design/motion.css`): no wallpaper (`data-ui="wallpaper"`), white glass for the Overview cards, the project page and the transition panel, a tinted sidebar highlight, faint shadows, a light fade behind the card names.
- **Server** (`internal/api/themes.go`): `neon` and `neon-light` are built-in ids (can be chosen, can't be taken by a saved theme) and valid bases; one Go test. The running server must be restarted: until then it answers 422 to the new ids and the choice does not stay across a reload.
- **Tests:** the theme engine tests use the new ids; `appearance.test.tsx` is cut to the page's three rows and the Light/Dark switch.

**Not done:** a pass over every page in Light (checked: Projects, Overview, a project's Overview canvas); the launch intro and Home's orb screen are not adapted to a light page.

## Light beam, a toggle and the ink switch

- **Light beam:** Light no longer hides the wallpaper. It is the same beam, flipped: \`mix-blend-mode: multiply\`, inverted and cooled (\`invert\`, \`hue-rotate\`, \`sepia\`) at 30% opacity, so it is a soft shadow on the off-white page (\`design/pieces.css\`, \`data-ui="wallpaper"\`). Not done: the paper-grain texture.
- **Toggle:** a sun/moon icon at the end of the sidebar's icon row (\`app/ThemeToggle.tsx\`); the icon is the mode you would switch to. It sets Light or Dark in the existing store, so the choice is kept and synced as before (no \`data-theme\` or second storage; \`data-scheme\` is what the CSS reads).
- **Ink:** with Effects Full and no reduced motion, \`lib/switch-mode.ts\` runs the change in a view transition and shows the new look through a growing ragged mask (\`public/ink.svg\`) from the button, 1 s. For that change every other view-transition name is off (\`design/motion.css\`, \`data-theme-switch\`), or the page area and sidebar would cross-fade by themselves. Effects Reduced, Off, reduced motion, and browsers without view transitions: a plain cut. Tests: \`lib/switch-mode.test.ts\`.
- **Checked:** the mask grew from 0 to about 5000 px over about 1 s and was gone after; the toggle flipped Light and back.

**Overview cards:** `border-radius: 12px` (`pieces.css`, the Overview's glass panels; their sheen layer follows with `inherit`).

## Light mode kept across a reload

- **Cause:** the running server (old build) answered 422 to the new theme ids, so the choice never reached it, and the next load took the server's older "dark" back.
- **Fix** (`theme/store.ts`): a choice that did not reach the server is flagged (`devdeck.theme.unsynced`); on the next load this browser's choice wins and is sent again, then the flag is cleared. A restart of the server on the new build makes the first send work too. Test in `theme/sync.test.ts`.
