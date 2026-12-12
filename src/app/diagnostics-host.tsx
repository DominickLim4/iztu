import { useEffect, useState } from 'react'
import { settingsStrings } from '@/features/settings'
import type { DeviceDiagnostics } from '@/platform/types'
import { Spinner } from '@/ui'

// Configurações › Sobre › Diagnóstico do aparelho. The screen and the measures load together, the
// first time Sobre is shown, never with the first page. The measures are the browser's own
// (src/platform/web/diagnostics.ts): the same in the web app and in the desktop app's window.

interface Loaded {
  Screen: typeof import('@/features/settings/DeviceDiagnostics').DeviceDiagnostics
  diagnostics: DeviceDiagnostics
}

let loading: Promise<Loaded> | null = null

function loadDiagnostics(): Promise<Loaded> {
  loading ??= Promise.all([
    import('@/features/settings/DeviceDiagnostics'),
    import('@/platform/web/diagnostics'),
  ]).then(
    ([screen, measures]) => ({
      Screen: screen.DeviceDiagnostics,
      diagnostics: measures.createDeviceDiagnostics(),
    }),
    (error: unknown) => {
      // Offline before it was ever fetched: the next visit to Sobre tries again.
      loading = null
      throw error
    },
  )
  return loading
}

export function DiagnosticsSettingsSlot() {
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null)
  useEffect(() => {
    let current = true
    loadDiagnostics().then(
      (value) => {
        if (current) setLoaded(value)
      },
      () => {
        if (current) setLoaded('failed')
      },
    )
    return () => {
      current = false
    }
  }, [])
  if (loaded === null) return <Spinner size={16} />
  if (loaded === 'failed') return <p role="alert">{settingsStrings.about.diagnosticsLoadFailed}</p>
  const { Screen, diagnostics } = loaded
  return <Screen diagnostics={diagnostics} />
}
