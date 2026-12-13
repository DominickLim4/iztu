import { captureAddress, getModules, type ModuleCaptures, type PageAddress } from '@/kernel'
import { startModules } from './modules'

// The first thing the page's entry module runs (imported first in src/main.tsx), before the router
// or anything else reads the address: the modules and the navigation they move by are installed,
// then each module takes its part out of the address (a login's return): every module's parameters
// leave the address bar before any module is asked, each is shown only its own, and an address a
// module takes loses its query and fragment, without a new history entry. What they took reaches
// their starts in the bootstrap, which keeps no copy, and from there their providers alone.

const address: PageAddress = {
  href: () => location.href,
  replace: (url) => {
    history.replaceState(null, '', url)
  },
}

startModules()

export const entryCaptures: ModuleCaptures = captureAddress(getModules().modules, address)

// A module's part always arrives by loading the page. A fragment that looks like one arriving later
// (a link followed inside the open app) is taken out of the address the same way, and dropped.
// This listener is added before the router's, so the router only ever sees the cleaned address.
window.addEventListener('hashchange', () => {
  captureAddress(getModules().modules, address)
})
