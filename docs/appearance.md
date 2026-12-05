# Appearance: themes, mode and motion

How devdeck looks is set on **Settings → Appearance**. Changes show on the whole app as you make them.

## Mode

- **Light** and **Dark** show the theme you chose for that scheme.
- **System** follows your operating system and switches by itself between your light theme and your dark theme.

One theme comes with devdeck: **Cyber** (dark, electric blue), and it is the default. Choosing a theme makes it the one for its scheme (a dark theme for dark, a light theme for light) and shows it. Both start as Cyber, so Light shows something different once you have made a light theme and chosen it. The mode is Dark until you change it.

The launch intro, the orb, the sidebar logo and the "dd." mark keep their own colours under Cyber. In a theme made from one of the older bases they follow that theme's colours.

## Style

devdeck has one style: Inter and JetBrains Mono, heavy titles ending in an accent-coloured full stop, upper-case mono labels (`// WORKSPACE`), a short accent bar beside the current page, a faint dot grid and glass menus. Your theme sets every colour, so it works with any theme, light or dark.

**Effects** (Off, Reduced, Full; Full until you choose) sets how much moves and glows: the orb and the dot lens on Home, the launch intro, and, with Full only, the glow (on buttons, and around menus and other floating layers, which below Full have no shadow at all) and, on a dark page, faint scanlines (not on Home) with a soft vignette behind the page (barely visible on a near-black one). Reduced draws still frames and a short fade instead of the intro; Off draws plain art. The focus ring shows at every setting. **Reduce motion** (or your system's setting) turns movement into cuts.

Behind every page but Home is one moving background: the dot grid, particles in the accent colour and a soft light. It shifts as you change page and a little with the pointer, brightens while devdeck works and tints red once when something fails. With Full it moves; with Reduced it is one still picture without the light; with Off or Reduce motion there is only the page's still dot grid. It pauses when the window is hidden or not in use.

Changing page, with Full: the old page falls back, the new title arrives first, and going back plays it in reverse. Leaving Home, the big orb flies into a small one in the top bar and the page's name flies into its title; going home flies the orb back. The small orb brightens while devdeck works and rings once when something fails. Reduced fades. Off, Reduce motion and changes made with the keyboard (except picking from Home's menu) don't animate.

## Make your own theme

1. Pick a theme and press **Duplicate & edit**. The built-in themes can't be changed; your copy can.
2. Change the colours. Each row has a swatch (it opens a colour picker), a hex box and a grade:
   - **AAA** (7:1 or more) and **AA** (meets what that colour needs) are fine.
   - **LOW** means some text or status colour is hard to read on the background. The preview under the list says which. A low theme still saves; it is your choice.
3. Press **Save** to keep it, or **Discard** to go back. Leaving the page with unsaved changes asks first.

The ten colours are the background, menus and panels, buttons and fields, text, the selected marker, the primary button, and the four status colours (success, warning, error, neutral). The rest (softer text, hover and pressed fills, the sidebar, the timeline tones) are worked out from them. Open **Advanced** to set any of those yourself; a colour you set there stays as you set it.

Radius, shadows, type and motion are the same in every theme.

## Copy, rename, export, import, delete

- **Rename** by editing the name at the top of your theme.
- **Duplicate** makes a copy with the same colours.
- **Export** downloads `<name>.devdeck-theme.json`. **Import** reads one; it gets an id of its own, so it never overwrites a theme you have.
- **Delete** asks first. If a mode was using that theme, it goes back to Cyber.

A theme file holds only colours:

```json
{
  "schema": 1,
  "id": "sunset",
  "name": "Sunset",
  "base": "cyber",
  "colors": { "primary": "#ffb454", "--ink-2": "#ccddee" }
}
```

`base` is `cyber`, or `paper` or `paper-dark`: those two were built in before Cyber, are no longer themes to pick, and stay as bases so themes saved or exported on them look as they did. A colour is a role (`background`, `cards`, `controls`, `text`, `primary`, `selected`, `success`, `warning`, `error`, `neutral`) or one of the Advanced tokens, always as `#rgb` or `#rrggbb`. Anything else in a file is dropped, and a file with a bad colour is refused with the reason. Nothing in a theme is ever run or put into a stylesheet as text.

## Reduce motion

Turn it **On** to stop spinners and pulses and make every move a cut. devdeck also does this by itself when your operating system asks for reduced motion.

## Where it is kept

- Themes, the mode and the theme for each scheme are kept by the devdeck app (in its database), so the browser and the desktop window show the same ones.
- This browser keeps a copy of the colours, so the page has the right colours from the first moment, and uses it when the app can't be reached.
- Reduce motion is kept in this browser only.
- At most 30 themes are kept.
- Claude Code's connector can't read or change any of it.

## For developers

- `web/src/design/tokens.css` is Cyber: the colours every page uses as CSS variables. Components use the variables, never fixed colours.
- `web/src/theme/` holds the rest: `types.ts` (the roles and the Advanced tokens), `derive.ts` (how colours are worked out from the roles), `builtins.ts` (Cyber and the two older bases; a test keeps Cyber equal to `tokens.css`), `checks.ts` (contrast), `validate.ts` and `file.ts` (theme files), `apply.ts` (sets the variables), `store.ts` (the choice of mode and themes, and syncing with the server), `server.ts`.
- The server side is `internal/api/themes.go` (`/api/v1/appearance`), on the `themes` table and the `settings` table.
- The plan and what was built, step by step, are in [`dev-plans/2026-11-01-custom-themes/`](../dev-plans/2026-11-01-custom-themes/plan.md).
