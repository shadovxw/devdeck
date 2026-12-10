// Added for devdeck: draft-js (the card text editor) reads Node's `global`, which
// webpack provided and Vite does not. Imported first in devdeck.tsx, before any
// module that loads draft-js.
const g = globalThis as typeof globalThis & {global?: typeof globalThis}
if (!g.global) {
    g.global = globalThis
}

export {}
