import { Maximize, SlidersHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { placeHref, useModuleHost, usePane, type ScreenProps } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useIndexData, useIndexStatus, useOpenVault, useVaultIndex } from '@/session'
import {
  Button,
  EmptyState,
  IconButton,
  Notice,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
} from '@/ui'
import { reducedMotion } from '@/ui/motion'
import { Switch } from '@/ui/Switch'
import type { VaultIndex } from '@/vault'
import {
  DEFAULT_GRAPH_FILTERS,
  GRAPH_GLOBAL,
  GRAPH_KIND,
  GRAPH_LOCAL,
  type GraphFilters,
  type GraphPicture,
} from '@/vault/contrib/graph-queries'
import { noteExcerpt } from './card-text'
import { GraphCanvas, type GraphCanvasHandle, type NodeDetails } from './GraphCanvas'
import { GraphList } from './GraphList'
import { buildModel, loose, searchMatches, type GraphModel } from './model'
import type { GraphLocation } from './module'
import { WHOLE_GRAPH, localGraphPlace } from './places'
import type { LayoutScope } from './positions'
import { graphStrings as text } from './strings'
import { useGraphLayout } from './use-layout'
import './graph.css'

// Grafo's screen: the whole graph with its filters, or a note's graph, `depth` links around it.
// The index makes the picture (its worker, see src/vault/contrib/graph.ts), the layout worker
// places it on a sphere, the canvas draws it; the list shows the same notes and links as text.
// The drawing has its own dark ground in every theme (graph.css), as the memory map it follows.

type ViewMode = 'graph' | 'list'

/** The filters of the whole graph and the view, kept while the page lives. */
let remembered: { filters: GraphFilters; mode: ViewMode } = {
  filters: DEFAULT_GRAPH_FILTERS,
  mode: 'graph',
}

const PHYSICS_KEY = 'graph-physics'
/** A note larger than this is not read for its card's first words: its name is enough. */
const EXCERPT_MAX_BYTES = 256 * 1024

/** The same picture: the same notes, names, kinds and links (a re-read that changed nothing). */
function samePicture(a: GraphPicture, b: GraphPicture): boolean {
  if (a.center !== b.center || a.paths.length !== b.paths.length) return false
  if (a.edges.length !== b.edges.length || a.total !== b.total) return false
  for (let i = 0; i < a.paths.length; i++) {
    if (a.paths[i] !== b.paths[i] || a.labels[i] !== b.labels[i] || a.kinds[i] !== b.kinds[i]) {
      return false
    }
  }
  for (let k = 0; k < a.edges.length; k++) if (a.edges[k] !== b.edges[k]) return false
  return a.folders.join('\n') === b.folders.join('\n') && a.tags.join('\n') === b.tags.join('\n')
}

/** Whether the physics is on: as chosen on this device, else on unless motion is reduced. */
function usePhysics(local: ReturnType<typeof useModuleHost>['local']) {
  const [chosen, setChosen] = useState<boolean | null>(null)
  useEffect(() => {
    let current = true
    local.get<unknown>(PHYSICS_KEY).then(
      (value) => {
        if (current && typeof value === 'boolean') setChosen(value)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [local])
  const set = useCallback(
    (on: boolean) => {
      setChosen(on)
      local.set(PHYSICS_KEY, on).catch(() => undefined)
    },
    [local],
  )
  return [chosen ?? !reducedMotion(), set] as const
}

function affectsGraph(changed: VaultPath[]): boolean {
  return changed.some((path) => /\.md$/iu.test(path))
}

export function GraphRoute({ location, headingRef }: ScreenProps<GraphLocation>) {
  const host = useModuleHost()
  const pane = usePane()
  const vault = useOpenVault()
  const index = useVaultIndex()
  const status = useIndexStatus()
  const [filters, setFiltersState] = useState(remembered.filters)
  const [mode, setModeState] = useState<ViewMode>(remembered.mode)
  const [query, setQuery] = useState('')
  const [physics, setPhysics] = usePhysics(host.local)
  const [attempt, setAttempt] = useState(0)
  const [spoken, setSpoken] = useState('')
  const canvas = useRef<GraphCanvasHandle>(null)
  const summaryId = useId()
  const keysId = useId()
  const searchId = useId()
  const local = location.note !== null

  const setFilters = (change: Partial<GraphFilters>) => {
    setFiltersState((now) => {
      const next = { ...now, ...change }
      remembered = { ...remembered, filters: next }
      return next
    })
  }
  const setMode = (next: ViewMode) => {
    remembered = { ...remembered, mode: next }
    setModeState(next)
  }

  const read = useMemo(
    () => (index: VaultIndex) =>
      location.note === null
        ? index.contribution(GRAPH_GLOBAL, filters)
        : index.contribution(GRAPH_LOCAL, location.note, location.depth, filters.areas),
    // `attempt` reads again after a failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.note, location.depth, filters, attempt],
  )
  const data = useIndexData(read, affectsGraph)

  // The picture shown: a new one only when it changed, so a save elsewhere does not lay out again.
  const [picture, setPicture] = useState<GraphPicture | null>(null)
  const [seen, setSeen] = useState<GraphPicture | null>(null)
  const fresh = data.status === 'ready' ? data.value : null
  if (fresh !== seen) {
    setSeen(fresh)
    if (fresh !== null && (picture === null || !samePicture(picture, fresh))) setPicture(fresh)
  }
  const model = useMemo<GraphModel | null>(
    () => (picture === null ? null : buildModel(picture)),
    [picture],
  )

  const scope = useMemo<LayoutScope | null>(
    () =>
      location.note === null
        ? { kind: 'global' }
        : { kind: 'local', path: location.note, depth: location.depth },
    [location.note, location.depth],
  )
  const layout = useGraphLayout({
    model: mode === 'graph' ? model : null,
    scope,
    live: physics,
    local: host.local,
    vaultId: vault.info.vaultId,
    draw: (xy) => {
      canvas.current?.positions(xy)
    },
  })
  useEffect(() => {
    if (layout.phase === 'settled' && !layout.kept) canvas.current?.settled()
  }, [layout.phase, layout.kept])

  const matches = useMemo(
    () => (model === null ? null : searchMatches(model, query)),
    [model, query],
  )
  const found = useMemo(() => {
    if (matches === null) return null
    let count = 0
    for (const value of matches) count += value
    return count
  }, [matches])
  // Says how many the search found, once the typing pauses.
  useEffect(() => {
    if (found === null) return
    const timer = setTimeout(() => {
      setSpoken(text.found(found))
    }, 500)
    return () => {
      clearTimeout(timer)
    }
  }, [found])

  // The card of a chosen note: what the index knows of it, and its first words (one read, no write).
  const describe = useCallback(
    async (node: number): Promise<NodeDetails | null> => {
      const path = model?.paths[node]
      if (path === undefined || index === null) return null
      const meta = await index.note(path)
      if (meta === null) return null
      let excerpt = ''
      if (meta.size <= EXCERPT_MAX_BYTES && meta.issue === undefined) {
        try {
          excerpt = noteExcerpt((await vault.fs.readText(path)).text, model?.labels[node] ?? '')
        } catch {
          excerpt = ''
        }
      }
      return { tags: meta.tags, updated: meta.mtime > 0 ? meta.mtime : null, excerpt }
    },
    [model, index, vault],
  )

  const pathOf = (node: number) => model?.paths[node] ?? ''
  const hrefOf = (node: number) => placeHref(host.linkPlace(pathOf(node)))
  const open = (node: number, beside: boolean) => {
    const path = model?.paths[node]
    if (path === undefined) return
    const place = host.linkPlace(path)
    // A note's graph sits beside its notes: what it opens goes to the other pane, and the
    // keyboard stays here to go on exploring.
    if (pane.room && (beside || local)) pane.go(place, { beside: true, stay: local })
    else pane.go(place)
  }

  const centerLabel =
    model !== null && model.center !== -1 ? (model.labels[model.center] ?? '') : null
  const title = local && centerLabel !== null ? text.localTitle(centerLabel) : text.title
  const edgesCount = model === null ? 0 : model.edges.length / 2
  const summary = model === null ? '' : text.summary(model.n, edgesCount, loose(model))
  const active =
    (filters.folder === null ? 0 : 1) +
    (filters.tag === null ? 0 : 1) +
    (filters.orphans ? 0 : 1) +
    (filters.areas ? 0 : 1)

  const kinds = useMemo(() => {
    const seen = new Set<number>()
    if (model !== null) for (const kind of model.kinds) seen.add(kind)
    return seen
  }, [model])

  let body
  if (data.status === 'error' && picture === null) {
    body = (
      <Notice
        tone="negative"
        title={text.failed}
        action={
          <Button
            size="sm"
            onClick={() => {
              setAttempt((value) => value + 1)
            }}
          >
            {text.retry}
          </Button>
        }
      />
    )
  } else if (model === null) {
    const building =
      status.status === 'ready' && status.value.phase === 'scanning'
        ? text.building(status.value.indexed, status.value.total)
        : text.loading
    body = (
      <p className="gr-wait" role="status">
        {building}
      </p>
    )
  } else if (local && model.center === -1) {
    body = <EmptyState>{text.missing}</EmptyState>
  } else if (model.n === 0) {
    body = <EmptyState>{picture?.total === 0 ? text.emptyVault : text.emptyFiltered}</EmptyState>
  } else if (mode === 'list') {
    body = <GraphList model={model} matches={matches} hrefOf={hrefOf} open={open} />
  } else {
    body = (
      <div
        className="gr-stage"
        data-tour="graph-stage"
        data-phase={layout.phase}
        data-kept={layout.kept ? '' : undefined}
      >
        <GraphCanvas
          ref={canvas}
          model={model}
          matches={matches}
          label={centerLabel === null ? text.canvas : text.canvasLocal(centerLabel)}
          describedBy={`${summaryId} ${keysId}`}
          open={open}
          describe={describe}
          announce={setSpoken}
        />
        {layout.phase === 'laying' ? (
          <p className="gr-laying" role="status">
            {text.laying}
          </p>
        ) : null}
        <ul className="gr-legend" aria-label={text.legend}>
          {local ? (
            <li>
              <span className="gr-dot" data-kind="center" aria-hidden="true" />
              {text.legendCurrent}
            </li>
          ) : null}
          <li>
            <span className="gr-dot" data-kind="note" aria-hidden="true" />
            {text.legendNote}
          </li>
          {kinds.has(GRAPH_KIND.course) ? (
            <li>
              <span className="gr-dot" data-kind="course" aria-hidden="true" />
              {text.legendCourse}
            </li>
          ) : null}
          {kinds.has(GRAPH_KIND.roadmap) ? (
            <li>
              <span className="gr-dot" data-kind="roadmap" aria-hidden="true" />
              {text.legendRoadmap}
            </li>
          ) : null}
        </ul>
        <div className="gr-zoom">
          <IconButton
            label={text.zoomIn}
            icon={<ZoomIn />}
            onClick={() => canvas.current?.zoomBy(1.25)}
          />
          <IconButton
            label={text.zoomOut}
            icon={<ZoomOut />}
            onClick={() => canvas.current?.zoomBy(0.8)}
          />
          <IconButton label={text.fit} icon={<Maximize />} onClick={() => canvas.current?.fit()} />
        </div>
      </div>
    )
  }

  const filterPanel = (
    <div className="gr-filters">
      {local ? (
        <div className="ui-field">
          <span className="ui-field-label" aria-hidden="true">
            {text.localDepth}
          </span>
          <SegmentedControl
            label={text.localDepth}
            value={String(location.depth) as '1' | '2'}
            options={[
              { value: '1', label: text.localDepthOption(1) },
              { value: '2', label: text.localDepthOption(2) },
            ]}
            onValueChange={(value) => {
              if (location.note === null) return
              pane.go(localGraphPlace(location.note, value === '2' ? 2 : 1), { replace: true })
            }}
          />
        </div>
      ) : (
        <>
          <div className="ui-field">
            <label className="ui-field-label" htmlFor={`${searchId}-folder`}>
              {text.folder}
            </label>
            <select
              id={`${searchId}-folder`}
              className="ui-input"
              value={filters.folder ?? ''}
              onChange={(event) => {
                setFilters({ folder: event.target.value === '' ? null : event.target.value })
              }}
            >
              <option value="">{text.allFolders}</option>
              {(picture?.folders ?? []).map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>
          </div>
          {(picture?.tags.length ?? 0) === 0 ? null : (
            <div className="ui-field">
              <label className="ui-field-label" htmlFor={`${searchId}-tag`}>
                {text.tag}
              </label>
              <select
                id={`${searchId}-tag`}
                className="ui-input"
                value={filters.tag ?? ''}
                onChange={(event) => {
                  setFilters({ tag: event.target.value === '' ? null : event.target.value })
                }}
              >
                <option value="">{text.allTags}</option>
                {(picture?.tags ?? []).map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="ui-field">
            <label className="ui-field-label" htmlFor={`${searchId}-depth`}>
              {text.depth}
            </label>
            <select
              id={`${searchId}-depth`}
              className="ui-input"
              value={String(filters.depth)}
              disabled={filters.folder === null && filters.tag === null}
              aria-describedby={`${searchId}-depth-hint`}
              onChange={(event) => {
                setFilters({ depth: Number(event.target.value) })
              }}
            >
              {[0, 1, 2, 3].map((depth) => (
                <option key={depth} value={depth}>
                  {text.depthOption(depth)}
                </option>
              ))}
            </select>
            <span className="ui-field-hint" id={`${searchId}-depth-hint`}>
              {text.depthHint}
            </span>
          </div>
          <Switch
            checked={filters.orphans}
            onCheckedChange={(orphans) => {
              setFilters({ orphans })
            }}
            label={text.orphans}
            description={text.orphansText}
          />
        </>
      )}
      <Switch
        checked={filters.areas}
        onCheckedChange={(areas) => {
          setFilters({ areas })
        }}
        label={text.areas}
        description={text.areasText}
      />
      <hr className="gr-filters-rule" />
      <Switch
        checked={physics}
        onCheckedChange={setPhysics}
        label={text.physics}
        description={reducedMotion() ? text.physicsReduced : text.physicsText}
      />
      {local ? (
        <a className="gr-filters-link" href={placeHref(WHOLE_GRAPH)}>
          {text.whole}
        </a>
      ) : active === 0 ? null : (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setFilters({ folder: null, tag: null, orphans: true, areas: true })
          }}
        >
          {text.resetFilters}
        </Button>
      )}
    </div>
  )

  return (
    <div className="gr" data-local={local ? '' : undefined}>
      <header className="gr-head">
        <div className="gr-heading">
          <h1 ref={headingRef} tabIndex={-1}>
            {title}
          </h1>
          <p className="gr-summary" id={summaryId}>
            {summary}
          </p>
        </div>
        <div className="gr-tools">
          <label className="ui-visually-hidden" htmlFor={searchId}>
            {text.search}
          </label>
          <input
            id={searchId}
            className="ui-input gr-search"
            type="search"
            value={query}
            placeholder={text.searchPlaceholder}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
          <Popover>
            <PopoverTrigger asChild>
              <Button icon={<SlidersHorizontal />} collapsible data-tour="graph-filters">
                {active === 0 ? text.filters : text.filtersActive(active)}
              </Button>
            </PopoverTrigger>
            <PopoverContent label={text.filtersTitle} className="gr-popover">
              {filterPanel}
            </PopoverContent>
          </Popover>
          <SegmentedControl
            label={text.view}
            value={mode}
            options={[
              { value: 'graph', label: text.asGraph },
              { value: 'list', label: text.asList },
            ]}
            onValueChange={setMode}
            data-tour="graph-view"
          />
        </div>
      </header>
      <p className="ui-visually-hidden" id={keysId}>
        {text.keys}
      </p>
      <div className="gr-body">{body}</div>
      <p className="ui-visually-hidden" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
    </div>
  )
}
