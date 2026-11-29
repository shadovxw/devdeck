# Home: split index

**Status:** mockup approved by the owner on 2026-11-28. **H1 built 2026-11-29** (the layout, menu and dot lens). H2 (the intro) is not built: until then the intro is unchanged, and its particles stream straight into Home's orb in its new place.

| Step | What | Done when |
|---|---|---|
| H1 | Split layout, the menu, the dot lens | Every built page is reachable by pointer, arrows, number or search; nothing is covered from 900px wide; one column below that |
| H2 | The intro: the orb forms in the centre, moves left, the page fades in group by group | Plays once on a cold start with Effects Full; any key skips it; the other modes are as before |

**Idea.** Replace the orbit on Home with a split page: the large orb partly off the left edge, and the pages as a numbered list on the right (00 Overview, then Work, Run and System). Behind both, the Neon dot grid gains a lens that follows the pointer.

**See it:** open [`mockup.html`](mockup.html) in a browser. The switches (bottom left, not part of the design) change the theme and the dots, and replay the intro.

**Intro (the owner's direction).** The logo comes in, then flies to the corner as today. The orb forms in the **centre** of the window, holds briefly, then moves left and grows into its place. As it arrives, the header, greeting, list and state line fade in one after another. This changes §8b there, where the particles stream straight into Home's orb slot. In the mockup: logo 0.2–1.9 s, orb forms 1.9–3.3 s, move 3.6–4.6 s, fade in from 4.3 s. Any key or click skips it, and it plays only with Full effects.

**The menu (owner: the plain list felt too simple).** The mockup's Menu switch compares Rich with Plain.
- One page is always selected; Overview to begin with. A bar slides to it, a thread runs from the orb to the bar, its name grows and takes the gradient (the screen's one gradient word), and its shortcut shows on the right.
- While you are choosing, the other names and markers dim; the small text does not. In the mockup, with a page selected, the menu text measured at least 5.6:1 in all three themes (over the page colour). The dot lens fades out near the text.
- Stacks and Connections show their built sub-pages as links when selected.
- A rail joins each group's pages (no diamonds, the owner's call: only the selected page is marked, by a bright stretch of the rail; the mockup's Marker switch also shows Dots), and each group says what it is about (nav.ts blurbs).
- Keys: ↑ ↓ move, Enter opens, 0–9 selects by number, G then the page's key jumps (shortcuts.ts). A one-line legend says so.
- Nothing in the menu is live: Home stays the same every time, and what runs stays on Overview.
- The bar and thread move; the travelling light and glow are Full effects only. Narrow windows drop the bar, thread and legend, and list sub-pages under their page.

**How it is built:**
- It replaces §8c of [the look plan](../2026-11-21-portfolio-look/plan.md).
- Home keeps its one WebGL orb. The dots are our own Canvas 2D layer, so there is no second WebGL context.
- Dots follow Effects: Full has the lens, Reduced and reduce motion a still frame, Off the CSS grid. Colours are read from theme tokens. The frame loop runs only while the lens moves, and the lens fades out near the text.
- The list is built from `nav.ts`. Ctrl K search, the orb's state line and the flight of a picked page's name into the sidebar stay. The G shortcuts are the sidebar's, which is mounted on Home too, so the menu only shows them.
- **Selection** follows focus, so Enter is the link's own. Every link stays in the Tab order. The arrows and numbers are left alone while typing, and the arrows also where a narrow page scrolls and the menu doesn't have the focus. The digits reach 0–9, so Settings (10) has none.
- Where the window is 900–1023px wide, a selected page with sub-pages shows no shortcut chips: there is no room (the link's tooltip has it).
- With no orb (Effects off, or no WebGL) the plain art stands beside the list, with no thread.

**Decided while building:**
- **Carry-across** (§8b there) is kept, and starts from the orb's new place.
- **Cost:** Home's orb is drawn at a pixel ratio of at most 1.5. Frame rate and idle CPU are not yet measured.
- **Diamonds:** [removed everywhere](../2026-11-29-no-diamonds/plan.md).
