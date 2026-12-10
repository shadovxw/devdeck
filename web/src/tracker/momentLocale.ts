// Added for devdeck: loads a moment locale on demand under Vite, replacing the
// original `require(\`moment/locale/${locale}\`)`, which only works under webpack.
// Importing a locale file registers it with moment as a side effect.

const locales = import.meta.glob('../../node_modules/moment/dist/locale/*.js')

export function loadMomentLocale(locale: string): Promise<unknown> | undefined {
    const load = locales[`../../node_modules/moment/dist/locale/${locale}.js`]
    return load ? load() : undefined
}
