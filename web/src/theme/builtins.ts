import { SCHEME_TOKENS, tokensWith } from "./derive";
import type { BaseId, RoleId, ThemeData, TokenMap } from "./types";

/**
 * What the orb, the launch intro and the logo draw with (design/orb/model.ts,
 * design/looks.css). On the two older bases they follow the theme's own colours; Cyber pins them.
 */
const ORB_FOLLOWS: TokenMap = {
  "--orb-primary": "var(--primary)",
  "--orb-critical": "var(--critical)",
  "--orb-good": "var(--good)",
  "--orb-warning": "var(--warning)",
  "--orb-ink": "var(--ink)",
  "--orb-ink-3": "var(--ink-3)",
  "--orb-link": "var(--link)",
  "--orb-bg": "var(--bg)",
};

/** Paper, a light base: no longer a theme to pick, only something an older custom theme starts from. */
const PAPER_TOKENS: TokenMap = {
  "color-scheme": "light",
  "--bg": "#ffffff",
  "--fill": "#f3f3f3",
  "--fill-hover": "#ebebeb",
  "--fill-press": "#e2e2e2",
  "--inset": "#fafafa",
  "--surface-float": "#ffffff",
  "--scrim": "rgba(10, 10, 10, 0.18)",
  "--ink": "#0a0a0a",
  "--ink-2": "#3d3d3d",
  "--ink-3": "#666666",
  "--primary": "#0b3d91",
  "--primary-hover": "#082f70",
  "--on-primary": "#ffffff",
  "--link": "#0b3d91",
  "--focus": "#0b3d91",
  "--selected": "#0a0a0a",
  "--accent-soft": "rgba(11, 61, 145, 0.08)",
  "--good": "#13892f",
  "--warning": "#b77f00",
  "--serious": "#c4562b",
  "--critical": "#c62f2f",
  "--neutral": "#8a8a8a",
  "--strip-ok": "#e2e2e2",
  "--strip-idle": "#a3a3a3",
  "--strip-off": "#f3f3f3",
  "--strip-bad": "#0a0a0a",
  "--shadow-float": "0 10px 30px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08)",
  "--sidebar": "var(--bg)",
  "--sidebar-foreground": "#3d3d3d",
  "--sidebar-primary": "#0a0a0a",
  "--sidebar-primary-foreground": "#ffffff",
  "--sidebar-accent": "#f3f3f3",
  "--sidebar-accent-foreground": "#0a0a0a",
  "--sidebar-ring": "#0b3d91",
  ...SCHEME_TOKENS.light,
  "--mark-prompt": "#0b0f12",
  "--mark-under": "#0b0f12",
  "--brand": "var(--orb-primary)",
  "--brand-dev": "#0b0f12",
  "--brand-deck-from": "var(--orb-primary)",
  "--brand-deck-to": "var(--orb-critical)",
  ...ORB_FOLLOWS,
};

/** The colours a person sees in each role's picker for Paper. */
const PAPER_ROLES: Record<RoleId, string> = {
  background: "#ffffff",
  cards: "#ffffff",
  controls: "#f3f3f3",
  text: "#0a0a0a",
  primary: "#0b3d91",
  selected: "#0a0a0a",
  success: "#13892f",
  warning: "#b77f00",
  error: "#c62f2f",
  neutral: "#8a8a8a",
};

/** The colours of Paper Dark: the same rules on a dark page, with the primary lightened to stay readable on it. */
const DARK_ROLES: Record<RoleId, string> = {
  background: "#0d0d0d",
  cards: "#171717",
  controls: "#1c1c1c",
  text: "#f2f2f2",
  primary: "#7aa7ff",
  selected: "#f2f2f2",
  success: "#3fb950",
  warning: "#d9a21b",
  error: "#f26b6b",
  neutral: "#8a8a8a",
};

/** What changes with a dark page besides the roles: the logo prompt needs a light version, and a shadow needs more weight. */
const DARK_EXTRA: TokenMap = {
  "--mark-prompt": "color-mix(in lab, var(--orb-primary) 25%, white)",
  "--mark-under": "var(--orb-critical)",
  "--brand": "var(--orb-primary)",
  "--brand-dev": "#f4f8f9",
  "--brand-deck-from": "var(--orb-primary)",
  "--brand-deck-to": "var(--orb-critical)",
  "--shadow-float": "0 10px 30px rgba(0, 0, 0, 0.5), 0 1px 2px rgba(0, 0, 0, 0.4)",
  ...SCHEME_TOKENS.dark,
};

const PAPER_DARK_TOKENS: TokenMap = { ...tokensWith(PAPER_TOKENS, DARK_ROLES), ...DARK_EXTRA };

/** The colours of Cyber, the theme devdeck ships with: near-black, cool, one electric blue. */
const CYBER_ROLES: Record<RoleId, string> = {
  background: "#05070b",
  cards: "#0c1018",
  // What looks.css's ink-at-5% fill comes to on a panel, for the pickers and the contrast checks.
  controls: "#141821",
  text: "#e8eef8",
  primary: "#3d8bff",
  selected: "#3d8bff",
  success: "#3dffa2",
  warning: "#ffd24a",
  error: "#ff4d6d",
  neutral: "#74819a",
};

// Plain hex throughout: derive.ts and checks.ts work these out, which they can't do with color-mix().
// The brand and logo-mark colours come from the dark base, unchanged.
const CYBER_TOKENS: TokenMap = {
  ...tokensWith(PAPER_DARK_TOKENS, {
    ...CYBER_ROLES,
    "--ink-2": "#a8b3c6",
    "--ink-3": "#74819a",
    "--inset": "#080b11",
    "--primary-hover": "#66a3ff",
    "--on-primary": "#05070b",
    "--link": "#9cc3ff",
    "--focus": "#3d8bff",
    "--sidebar-foreground": "#a8b3c6",
    "--sidebar-primary-foreground": "#05070b",
  }),
  "--scrim": "rgba(0, 0, 0, 0.6)",
  // The orb, the intro and the logo keep the colours the orb had before Cyber.
  "--orb-primary": "#c27aff",
  "--orb-critical": "#f87171",
  "--orb-good": "#4ade80",
  "--orb-warning": "#fbbf24",
  "--orb-ink": "#ffffff",
  "--orb-ink-3": "#9ca3af",
  "--orb-link": "#e9d5ff",
  "--orb-bg": "#0b0a0d",
};

/**
 * Default, the dark theme devdeck ships with: near-black, one cyan (it was the "Portfolio Neon" theme).
 * Paper Dark's rules with these colours; the orb, the intro and the logo follow them.
 */
const NEON_ROLES: Record<RoleId, string> = {
  background: "#0b0a0d",
  cards: "#141318",
  controls: "#1c1a22",
  text: "#f5f5f5",
  primary: "#22d3ee",
  selected: "#22d3ee",
  success: "#34d399",
  warning: "#fbbf24",
  error: "#f43f5e",
  neutral: "#737373",
};

const NEON_TOKENS: TokenMap = tokensWith(PAPER_DARK_TOKENS, {
  ...NEON_ROLES,
  "--focus": "#22d3ee",
  "--link": "#67e8f9",
  "--on-primary": "#000000",
  "--sidebar": "#0b0a0d",
});

/** Default light: Paper's rules with the same cyan, deepened so it reads on a white page. */
const NEON_LIGHT_ROLES: Record<RoleId, string> = {
  background: "#ffffff",
  cards: "#ffffff",
  controls: "#ececef",
  text: "#0b0a0d",
  primary: "#0e7490",
  selected: "#0e7490",
  success: "#15803d",
  warning: "#b45309",
  error: "#dc2626",
  neutral: "#737373",
};

const NEON_LIGHT_TOKENS: TokenMap = tokensWith(PAPER_TOKENS, {
  ...NEON_LIGHT_ROLES,
  "--focus": "#0891b2",
  "--link": "#0e7490",
  "--on-primary": "#ffffff",
  "--sidebar": "#ffffff",
});

export type BuiltIn = { id: BaseId; name: string; tokens: TokenMap; roles: Record<RoleId, string> };

/** Every base. Only the two in SHIPPED are offered as themes. */
export const BUILT_INS: Record<BaseId, BuiltIn> = {
  neon: { id: "neon", name: "Default", tokens: NEON_TOKENS, roles: NEON_ROLES },
  "neon-light": { id: "neon-light", name: "Default light", tokens: NEON_LIGHT_TOKENS, roles: NEON_LIGHT_ROLES },
  cyber: { id: "cyber", name: "Cyber", tokens: CYBER_TOKENS, roles: CYBER_ROLES },
  paper: { id: "paper", name: "Paper", tokens: PAPER_TOKENS, roles: PAPER_ROLES },
  "paper-dark": { id: "paper-dark", name: "Paper Dark", tokens: PAPER_DARK_TOKENS, roles: DARK_ROLES },
};

/** The themes that ship: one for each scheme. */
export const SHIPPED: Record<"light" | "dark", BaseId> = { light: "neon-light", dark: "neon" };
export const isShipped = (id: string): id is BaseId => id === SHIPPED.light || id === SHIPPED.dark;

/** What a custom theme made with no base named starts from. */
export const DEFAULT_BASE: BaseId = "neon";

/** The colour a role has in a theme: the one the person picked, or the base's own. */
export function roleColor(theme: Pick<ThemeData, "base" | "colors">, role: RoleId): string {
  return theme.colors[role] ?? BUILT_INS[theme.base].roles[role];
}

/** Every token of a theme: its base's, with the person's colours and what follows from them put in. */
export function tokensOf(theme: Pick<ThemeData, "base" | "colors">): TokenMap {
  return tokensWith(BUILT_INS[theme.base].tokens, theme.colors);
}
