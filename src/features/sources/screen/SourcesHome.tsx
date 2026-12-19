import { FolderPlus, Plus, Search, Sparkles, X } from 'lucide-react'
import { useId, type MouseEvent, type Ref } from 'react'
import { Button, EmptyState, IconButton, MenuItem, MoreMenu, Spinner } from '@/ui'
import type { GuideFile } from '@/vault/sources'
import { guideLinks } from '@/vault/sources-format'
import { findLinks, SOURCE_FILTERS, type SourceFilter } from '@/features/sources/model'
import { sourcesStrings as text } from '@/features/sources/strings'
import { GuideIcon } from './icons'
import { LinkRow, markerLabel } from './LinkRow'

export type SourcesData =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; guides: readonly GuideFile[] }

export interface SourcesHomeProps {
  headingRef: Ref<HTMLHeadingElement>
  data: SourcesData
  onRetry: () => void
  query: string
  onQueryChange: (query: string) => void
  filters: ReadonlySet<SourceFilter>
  onFiltersChange: (filters: ReadonlySet<SourceFilter>) => void
  hrefOf: (guide: GuideFile) => string
  onOpen: (guide: GuideFile, event: MouseEvent<HTMLAnchorElement>) => void
  onAddLink: () => void
  onNewGuide: () => void
  onSeed: () => void
  seeding: boolean
}

/** What the cards and the results do: every prop but the heading's ref. */
const NO_GUIDES: readonly GuideFile[] = []

type HomeActions = Omit<SourcesHomeProps, 'headingRef'>

function filterLabel(filter: SourceFilter): string {
  return filter === 'free' ? text.filter.free : markerLabel(filter)
}

/**
 * Fontes' page: every guide as a card (its icon, its name, what it is, some of its sites and how
 * many links), a search over every link and filters by marker. With a search or a filter on, the
 * links that match, guide by guide, in place of the cards.
 */
export function SourcesHome({ headingRef, ...props }: SourcesHomeProps) {
  const { data, query, filters } = props
  const searchId = useId()
  const searching = query.trim() !== '' || filters.size > 0
  const guides = data.status === 'ready' ? data.guides : NO_GUIDES
  const total = guides.reduce((sum, guide) => sum + guideLinks(guide.guide).length, 0)
  const found = searching ? findLinks(guides, query, filters, markerLabel) : []

  const toggle = (filter: SourceFilter) => {
    const next = new Set(filters)
    if (next.has(filter)) next.delete(filter)
    else next.add(filter)
    // "Gratuito" and "Pago" exclude each other.
    if (filter === 'free' && next.has('free')) next.delete('pago')
    if (filter === 'pago' && next.has('pago')) next.delete('free')
    props.onFiltersChange(next)
  }

  return (
    <div className="src">
      <header className="src-head">
        <div className="src-heading">
          <h1 ref={headingRef} tabIndex={-1}>
            {text.title}
          </h1>
          {data.status === 'ready' && guides.length > 0 ? (
            <span className="src-count">
              {text.guides(guides.length)}, {text.links(total)}
            </span>
          ) : null}
        </div>
        <div className="src-actions">
          <Button
            variant="primary"
            icon={<Plus aria-hidden="true" />}
            collapsible
            onClick={props.onAddLink}
            data-tour="sources-add"
          >
            {text.addLink}
          </Button>
          <MoreMenu label={text.more}>
            <MenuItem icon={<FolderPlus aria-hidden="true" />} onSelect={props.onNewGuide}>
              {text.newGuide}
            </MenuItem>
            <MenuItem icon={<Sparkles aria-hidden="true" />} onSelect={props.onSeed}>
              {text.seed}
            </MenuItem>
          </MoreMenu>
        </div>
      </header>

      {data.status === 'loading' ? (
        <p className="src-state" role="status">
          <Spinner size={14} label={null} />
          {text.loading}
        </p>
      ) : data.status === 'error' ? (
        <div className="src-state" role="alert">
          <p>{text.loadError}</p>
          <Button size="sm" onClick={props.onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : guides.length === 0 ? (
        <div className="src-body" data-tour="sources-guides">
          <EmptyState
            action={
              <div className="src-empty-actions">
                <Button
                  variant="primary"
                  icon={<Sparkles aria-hidden="true" />}
                  busy={props.seeding}
                  onClick={props.onSeed}
                >
                  {text.seed}
                </Button>
                <Button icon={<FolderPlus aria-hidden="true" />} onClick={props.onNewGuide}>
                  {text.newGuide}
                </Button>
              </div>
            }
          >
            <strong className="src-empty-title">{text.empty.title}</strong>
            <span className="src-empty-body">{text.empty.body}</span>
          </EmptyState>
        </div>
      ) : (
        <div className="src-body">
          <p className="src-lead">{text.lead}</p>
          <div className="src-tools" role="search">
            <div className="src-search">
              <Search className="src-search-icon" aria-hidden="true" />
              <label htmlFor={searchId} className="ui-visually-hidden">
                {text.search.label}
              </label>
              <input
                id={searchId}
                className="ui-input src-search-input"
                type="search"
                value={query}
                placeholder={text.search.placeholder}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  props.onQueryChange(event.target.value)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && query !== '') {
                    event.preventDefault()
                    props.onQueryChange('')
                  }
                }}
              />
              {query === '' ? null : (
                <IconButton
                  className="src-search-clear"
                  label={text.search.clear}
                  icon={<X aria-hidden="true" />}
                  onClick={() => {
                    props.onQueryChange('')
                  }}
                />
              )}
            </div>
            <div className="src-filters" role="group" aria-label={text.filter.label}>
              {SOURCE_FILTERS.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  className="src-filter"
                  aria-pressed={filters.has(filter)}
                  onClick={() => {
                    toggle(filter)
                  }}
                >
                  {filterLabel(filter)}
                </button>
              ))}
            </div>
          </div>
          <p className="ui-visually-hidden" role="status" aria-live="polite">
            {searching ? text.found(found.length) : ''}
          </p>
          {searching ? (
            <Results found={found} props={props} />
          ) : (
            <ul className="src-grid" data-tour="sources-guides" data-stagger>
              {guides.map((guide) => (
                <GuideCard key={guide.path} guide={guide} props={props} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function GuideCard({ guide, props }: { guide: GuideFile; props: HomeActions }) {
  const links = guideLinks(guide.guide)
  const names = links.slice(0, 3).map((link) => link.name)
  return (
    <li className="src-card ui-lift">
      <span className="src-card-icon" aria-hidden="true">
        <GuideIcon icon={guide.guide.icon} />
      </span>
      <h2 className="src-card-title">
        <a
          className="src-card-link"
          href={props.hrefOf(guide)}
          onClick={(event) => {
            props.onOpen(guide, event)
          }}
        >
          {guide.guide.title}
        </a>
      </h2>
      {guide.guide.about === '' ? null : <p className="src-card-about">{guide.guide.about}</p>}
      <p className="src-card-foot">
        <span className="src-card-count">{text.links(links.length)}</span>
        {names.length === 0 ? null : (
          <span className="src-card-inside">
            {text.guideCard.inside(names, links.length - names.length)}
          </span>
        )}
      </p>
    </li>
  )
}

function Results({ found, props }: { found: ReturnType<typeof findLinks>; props: HomeActions }) {
  if (found.length === 0) {
    return (
      <div className="src-state">
        <p>{text.noMatch}</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            props.onQueryChange('')
            props.onFiltersChange(new Set())
          }}
        >
          {text.filter.clear}
        </Button>
      </div>
    )
  }
  const byGuide = new Map<string, { guide: GuideFile; items: typeof found }>()
  for (const item of found) {
    const entry = byGuide.get(item.guide.path) ?? { guide: item.guide, items: [] }
    entry.items.push(item)
    byGuide.set(item.guide.path, entry)
  }
  return (
    <div className="src-results">
      {[...byGuide.values()].map(({ guide, items }) => {
        return (
          <section key={guide.path} className="src-section">
            <h2 className="src-section-title">
              <GuideIcon icon={guide.guide.icon} className="src-section-icon" />
              <a
                href={props.hrefOf(guide)}
                onClick={(event) => {
                  props.onOpen(guide, event)
                }}
              >
                {guide.guide.title}
              </a>
              <span className="src-section-count">{text.links(items.length)}</span>
            </h2>
            <ul className="src-links">
              {items.map((item) => (
                <LinkRow key={`${String(item.link.line)}:${item.link.url}`} link={item.link} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
