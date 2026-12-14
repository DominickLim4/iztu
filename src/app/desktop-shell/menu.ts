import type { ShellMenuCommand } from '@/platform/types'

// The installed app: the commands the system brings (the menu bar of a Mac; Ctrl+W on Windows,
// which has no menu bar), and its answer when the person (or the system, to shut down) asks it to
// quit.

/**
 * Closes the active tab of the focused pane (the last one clicked); not available when that pane
 * has no active tab. Registered by the shell's tabs.
 */
export const CLOSE_TAB_COMMAND = 'tabs.close'

/** The app's command behind each item of the menu bar; looking for updates and closing are apart. */
const COMMAND_OF: Record<Exclude<ShellMenuCommand, 'check-update' | 'close-tab'>, string> = {
  settings: 'nav.settings',
  'new-note': 'notes.new',
  palette: 'palette.toggle',
  shortcuts: 'help.shortcuts',
}

/**
 * A key press the page's own shortcut took can reach the menu item with the same keys too: within
 * this time, the menu's run is that same press.
 */
export const SAME_PRESS_MS = 500

export interface MenuCommandDeps {
  /** Runs an app command; false when it is not available now. */
  run(id: string): boolean
  ranFromKeyboardWithin(id: string, ms: number): boolean
  checkForUpdate(): void
  /** Closes the window as its close button does: what is open is saved first. */
  closeWindow(): void
}

export function runMenuCommand(command: ShellMenuCommand, deps: MenuCommandDeps): void {
  if (command === 'check-update') {
    deps.checkForUpdate()
    return
  }
  if (command === 'close-tab') {
    // ⌘W / Ctrl+W as in a browser: the tab, and the window only once there is no tab to close.
    if (deps.ranFromKeyboardWithin(CLOSE_TAB_COMMAND, SAME_PRESS_MS)) return
    if (!deps.run(CLOSE_TAB_COMMAND)) deps.closeWindow()
    return
  }
  const id = COMMAND_OF[command]
  if (deps.ranFromKeyboardWithin(id, SAME_PRESS_MS)) return
  deps.run(id)
}

/** The answer to a request to quit: yes once every pending edit is saved; otherwise stay and say so. */
export function quitAnswer({
  flush,
  onBlocked,
}: {
  flush: () => Promise<boolean>
  onBlocked: () => void
}): () => Promise<boolean> {
  return async () => {
    const saved = await flush().catch(() => false)
    if (!saved) onBlocked()
    return saved
  }
}
