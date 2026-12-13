// Where the project is published on GitHub Pages, and what lives where. The one place that knows
// these addresses: the assembly of the published folder (build/assemble-pages.ts) and the
// end-to-end tests read them from here. The app's own build does not: it uses relative addresses
// only and runs under any folder.

/** The project's folder on GitHub Pages: https://dominicklim4.github.io/iztu/ (the site). */
export const PAGES_BASE = '/iztu/'

/** The app's folder inside it. */
export const APP_FOLDER = 'app'

/** The app's address: https://dominicklim4.github.io/iztu/app/ */
export const APP_BASE = `${PAGES_BASE}${APP_FOLDER}/`
