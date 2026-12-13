import { lazy, Suspense } from 'react'
import { useMusic } from './MusicContext'
import { MusicModule } from './MusicModule'

// What the player draws in the shell, outside any screen: its segment at the end of the top bar
// (nothing while the player is off on this device) and its dock, which the shell mounts once so no
// navigation, pane, theme or sidebar change ever reloads the player's frame.

/**
 * The dock's code (its lists, its frame, its look) comes only where the player is on: it is off
 * by default, and the first load never carries it. Once it came, the dock stays mounted as before.
 */
const Dock = lazy(() => import('./MusicDock').then((loaded) => ({ default: loaded.MusicDock })))

/** The segment of the top bar; `className` is the look the shell gives its segments. */
export function MusicTopBarPiece({ className }: { className?: string }) {
  return <MusicModule className={[className, 'app-module-music'].filter(Boolean).join(' ')} />
}

export function MusicDockPiece() {
  const music = useMusic()
  if (!music.enabled) return null
  return (
    <Suspense fallback={null}>
      <Dock />
    </Suspense>
  )
}
