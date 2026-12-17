import { useEffect } from 'react'
import { useFocusedPlace } from '@/kernel'
import type { PluginRuntime } from './runtime'

// Tells the runtime which note the focused pane shows, as it changes: the `noteOpened` event of
// the plugins that may read it (the host passes it only to those). Drawn by the provider once the
// runtime is loaded; it draws nothing.

export function NoteWatcher({ runtime }: { runtime: PluginRuntime }) {
  const place = useFocusedPlace()
  const path =
    place !== null && (place.name === 'note' || place.name === 'file') && /\.md$/iu.test(place.path)
      ? place.path
      : null
  useEffect(() => {
    runtime.noteOpened(path)
  }, [runtime, path])
  return null
}
