/**
 * The card is named by a style rule for its key, not by a mark on its element: the Projects page
 * re-creates a card's element as the fan lays out, which would lose a style or an attribute on it,
 * and a rule follows whichever element is there.
 */
function nameCard(id: string): () => void {
  const rule = document.createElement("style");
  rule.dataset.carry = "";
  rule.textContent = `[data-ui="fan-card"][data-key="${CSS.escape(id)}"] { view-transition-name: project-card; }`;
  document.head.append(rule);
  return () => rule.remove();
}

/** How long the card's name stays on, with room to spare (design/motion.css, project-card). */
const CARRY_MS = 1000;

/**
 * Opening a project: its card on the Projects page and the project page's body share one
 * view-transition name for that one change, so the card grows into the page. Only with Effects Full,
 * and only for a card that is on screen; any other way in is the plain page change.
 */
export function carryCard(id: string, root: HTMLElement = document.documentElement): void {
  if (root.dataset.effects !== "full" || root.dataset.motion === "reduced") return;
  const card = [...document.querySelectorAll<HTMLElement>('[data-ui="fan-card"][data-key]')].find((el) => el.dataset.key === id);
  if (!card) return;
  const unname = nameCard(id);
  root.dataset.projectOpen = "";
  globalThis.setTimeout(() => {
    delete root.dataset.projectOpen;
    unname();
  }, CARRY_MS);
}

let leaving: { id: string; at: number } | undefined;

/**
 * Leaving a project page (it calls this as it unmounts): remember which project, so the Projects page
 * can name that project's card when it lands and the page shrinks back into it.
 */
export function leaveProject(id: string, now: number = Date.now()): void {
  leaving = { id, at: now };
}

/**
 * The Projects page has just rendered: if a project page was left a moment ago, its card takes the
 * name the page had, for that one change. Same rules as carryCard (Effects Full, on screen only).
 */
export function landCard(root: HTMLElement = document.documentElement, now: number = Date.now()): void {
  const from = leaving;
  leaving = undefined;
  if (!from || now - from.at > CARRY_MS || root.dataset.effects !== "full" || root.dataset.motion === "reduced") return;
  const card = [...document.querySelectorAll<HTMLElement>('[data-ui="fan-card"][data-key]')].find((el) => el.dataset.key === from.id);
  if (!card) return;
  const unname = nameCard(from.id);
  root.dataset.projectClose = "";
  globalThis.setTimeout(() => {
    delete root.dataset.projectClose;
    unname();
  }, CARRY_MS);
}
