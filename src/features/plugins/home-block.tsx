import { lazy, Suspense } from 'react'
import { useLoadedRuntime } from './provider'

// The plugins' block on Início, as Início loads it: nothing while no plugin runs on this page (it
// never loads the plugins for that), and what the running ones show once they do. The frames load
// with the first plugin that runs.

const HomeFrames = lazy(() =>
  import('./HomeFrames').then((loaded) => ({ default: loaded.PluginHomeFrames })),
)

export function PluginsHomeBlock() {
  const runtime = useLoadedRuntime()
  if (runtime === null) return null
  return (
    <Suspense fallback={null}>
      <HomeFrames runtime={runtime} />
    </Suspense>
  )
}
