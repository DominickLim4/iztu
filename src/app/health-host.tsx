import { useCallback, useEffect, useMemo, useState, type Ref } from 'react'
import type { AreaTexts, BrokenLink, FindingPlace, HealthData } from '@/features/health'
import type { VaultPath } from '@/platform/types'
import { useIndexData } from '@/session'
import { Button, Spinner } from '@/ui'
import type { VaultIndex } from '@/vault'
import { registerCommands, useModules, type HealthKindTexts, type ModuleRegistry } from '@/kernel'
import { useNotesHost } from './notes-host'
import { OfflineHint } from './offline/OfflineContext'
import { usePaneScope } from './panes/panes-host'
import { linkTarget, placeOf } from './health-places'
import { navigate, routeHref } from './router'
import { useAnnounce } from './shell/Announcer'
import { strings } from './strings'

// Saúde dos dados, composed here: the feature draws the report the index makes (nothing is read
// from the files for it), with the words each module gives its kinds of finding (loaded with the
// screen); this host says where each finding opens (a note at the link or the card, a module's
// thing) and creates the note a broken link asks for, the way the editor does.

type HealthModule = typeof import('@/features/health')

let modulePromise: Promise<HealthModule> | null = null

export function loadHealthModule(): Promise<HealthModule> {
  modulePromise ??= import('@/features/health').catch((error: unknown) => {
    modulePromise = null
    throw error
  })
  return modulePromise
}

/** The words of the kinds of finding the modules report, by kind, from their definitions. */
async function loadAreaTexts(registry: ModuleRegistry): Promise<AreaTexts> {
  const loaded = await Promise.all(
    registry.modules.map(async (definition) => definition.health?.()),
  )
  const areas = new Map<string, HealthKindTexts>()
  for (const entry of loaded) {
    for (const [kind, texts] of Object.entries(entry?.health.kinds ?? {})) areas.set(kind, texts)
  }
  return areas
}

function useHealthModule() {
  const registry = useModules()
  const [module, setModule] = useState<{ screen: HealthModule; areas: AreaTexts } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    Promise.all([loadHealthModule(), loadAreaTexts(registry)]).then(
      ([screen, areas]) => {
        if (current) setModule({ screen, areas })
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [attempt, registry])
  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }, [])
  return { module, failed, retry }
}

export function HealthRoute({ headingRef }: { headingRef: Ref<HTMLHeadingElement> }) {
  const { module, failed, retry } = useHealthModule()
  const { ensure } = useNotesHost()
  const announce = useAnnounce()
  const pane = usePaneScope()

  const [attempt, setAttempt] = useState(0)
  const read = useMemo(
    () => (index: VaultIndex) => index.health(),
    // A new reader for each attempt: useIndexData reads again when its reader changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt],
  )
  const measured = useIndexData(read)

  const open = useCallback(
    (place: FindingPlace) => {
      if (module === null) return
      const { route, reveal } = placeOf(place, module.areas)
      if (reveal === null || route.name !== 'note') {
        pane.navigate(route)
        return
      }
      const path: VaultPath = route.path
      ensure().then(
        ({ runtime }) => {
          runtime.requestReveal(path, reveal)
          pane.navigate(route)
        },
        () => {
          pane.navigate(route)
        },
      )
    },
    [ensure, module, pane],
  )

  const createNote = useCallback(
    (finding: BrokenLink) => {
      ensure()
        .then(async ({ runtime }) => {
          const created = await runtime.workspace.createLinkedNote(
            linkTarget(finding.target),
            finding.path,
          )
          const title = created.slice(created.lastIndexOf('/') + 1).replace(/\.md$/iu, '')
          announce(strings.health.created(title), 'positive')
          runtime.requestFocus(created)
          pane.navigate({ name: 'note', path: created })
        })
        .catch(() => {
          announce(strings.health.createFailed, 'negative')
        })
    },
    [announce, ensure, pane],
  )

  if (module === null) {
    return (
      <div className="notes-loading" aria-busy={!failed}>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {strings.commands.health}
          </h1>
          {failed ? (
            <div className="notes-loading-status" role="alert">
              <p>{strings.health.loadFailed}</p>
              <OfflineHint onOnline={retry} />
              <Button size="sm" onClick={retry}>
                {strings.notes.retry}
              </Button>
            </div>
          ) : (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {strings.health.loading}
            </p>
          )}
        </div>
      </div>
    )
  }

  const data: HealthData =
    measured.status === 'ready'
      ? { status: 'ready', report: measured.value }
      : measured.status === 'error'
        ? { status: 'error' }
        : { status: 'loading' }

  const { HealthScreen } = module.screen
  return (
    <HealthScreen
      headingRef={headingRef}
      data={data}
      areas={module.areas}
      onRetry={() => {
        setAttempt((value) => value + 1)
      }}
      placeHref={(place) => routeHref(placeOf(place, module.areas).route)}
      onOpen={open}
      onCreateNote={createNote}
    />
  )
}

/** The palette's way to Saúde dos dados (it is also in Configurações › Dados). */
export function useHealthCommands(): void {
  useEffect(
    () =>
      registerCommands([
        {
          id: 'vault.health',
          title: strings.commands.health,
          group: strings.commands.groups.vault,
          keywords: [
            'saúde',
            'saude',
            'vault',
            'links quebrados',
            'link quebrado',
            'notas soltas',
            'órfãs',
            'orfas',
            'arrumar',
            'problemas',
            'cartões',
          ],
          run: () => {
            navigate({ name: 'health' })
          },
        },
      ]),
    [],
  )
}
