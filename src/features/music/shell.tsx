import { MusicDock } from './MusicDock'
import { MusicModule } from './MusicModule'

// What the player draws in the shell, outside any screen: its segment at the end of the top bar
// (nothing while the player is off on this device) and its dock, which the shell mounts once so no
// navigation, pane, theme or sidebar change ever reloads the player's frame.

/** The segment of the top bar; `className` is the look the shell gives its segments. */
export function MusicTopBarPiece({ className }: { className?: string }) {
  return <MusicModule className={[className, 'app-module-music'].filter(Boolean).join(' ')} />
}

export function MusicDockPiece() {
  return <MusicDock />
}
