// The menu bar's module (its menus, the data they read, the bar itself), loaded apart from the first
// screen: at once on a device that uses the bar, and after the first screen in the sidebar mode,
// whose areas open the same menus beside them (NavFlyout).

type MenuBarModule = typeof import('./menubar/AppMenuBar')

let promise: Promise<MenuBarModule> | null = null

export function loadMenuBar(): Promise<MenuBarModule> {
  promise ??= import('./menubar/AppMenuBar').catch((error: unknown) => {
    promise = null
    throw error
  })
  return promise
}
