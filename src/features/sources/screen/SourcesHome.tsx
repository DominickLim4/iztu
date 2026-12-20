import { FolderPlus, Library, Plus, Search, X } from 'lucide-react'
import { useId, useState, type MouseEvent, type ReactNode, type Ref } from 'react'
import { Button, EmptyState, IconButton, MenuItem, MoreMenu, Spinner } from '@/ui'
import { useEntrance } from '@/ui/motion'
import type { GuideFile } from '@/vault/sources'
import { guideLinks } from '@/vault/sources-format'
import { groupGuides, type SourceGroup } from '@/features/sources/groups'
import {
  findLinks,
  SOURCE_FILTERS,
  toggleFilter,
  type FoundLink,
  type SourceFilter,
} from '@/features/sources/model'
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
  onAcervos: () => void
}

const NO_GUIDES: readonly GuideFile[] = []

/** What the cards and the results do: every prop but the heading's ref. */
type HomeActions = Omit<SourcesHomeProps, 'headingRef'>

function filterLabel(filter: SourceFilter): string {
  return filter === 'free' ? text.filter.free : markerLabel(filter)
}

function linkCount(guides: readonly GuideFile[]): number {
  return guides.reduce((sum, guide) => sum + guideLinks(guide.guide).length, 0)
}

/**
 * Fontes' page: the categories grouped by theme (Fundamentos, Linguagens, Frontend…), each group
 * with its title, its rule and its hue, then its categories as cards (an outline icon in the
 * group's hue, the name, what it is, how many links and some of their sites). A search over every
 * link and filters by marker; with one on, the links that match, still grouped, category by
 * category. "Acervos" opens the ready-made collections.
 */
export function SourcesHome({ headingRef, ...props }: SourcesHomeProps) {
  const { data, query, filters } = props
  const searchId = useId()
  const searching = query.trim() !== '' || filters.size > 0
  const guides = data.status === 'ready' ? data.guides : NO_GUIDES
  const total = linkCount(guides)
  const found = searching ? findLinks(guides, query, filters, markerLabel) : []
  // The groups rise in one after another when the page opens with them. A search or a filter ends
  // that at once: the groups that come back after it are simply there.
  const [searched, setSearched] = useState(false)
  if (searching && !searched) setSearched(true)
  const entering = useEntrance(data.status === 'ready' && guides.length > 0) && !searched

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
            icon={<Library aria-hidden="true" />}
            collapsible
            onClick={props.onAcervos}
            data-tour="sources-acervos"
          >
            {text.acervosButton}
          </Button>
          <Button
            // With no category yet the page's one main action is the empty state's "Acervos".
            variant={data.status === 'ready' && guides.length === 0 ? 'secondary' : 'primary'}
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
        <div className="src-body">
          <EmptyState
            action={
              <div className="src-empty-actions">
                <Button
                  variant="primary"
                  icon={<Library aria-hidden="true" />}
                  onClick={props.onAcervos}
                >
                  {text.acervosButton}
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
                    props.onFiltersChange(toggleFilter(filters, filter))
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
            <div
              className="src-groups"
              data-tour="sources-guides"
              data-stagger={entering ? '' : undefined}
            >
              {groupGuides(guides).map(({ group, guides: inGroup }) => (
                <GroupSection
                  key={group?.id ?? ''}
                  group={group}
                  count={text.group.count(inGroup.length, linkCount(inGroup))}
                >
                  <ul className="src-grid">
                    {inGroup.map((guide) => (
                      <GuideCard key={guide.path} guide={guide} props={props} />
                    ))}
                  </ul>
                </GroupSection>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** A theme group: its title in its hue over a rule of the same hue, then what it holds. */
function GroupSection({
  group,
  count,
  children,
}: {
  group: SourceGroup | null
  count: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="src-group" data-hue={group?.hue ?? 'none'} aria-labelledby={id}>
      <header className="src-group-head">
        <h2 id={id} className="src-group-title">
          {group?.label ?? text.group.others}
        </h2>
        <span className="src-group-count">{count}</span>
      </header>
      {children}
    </section>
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
      <h3 className="src-card-title">
        <a
          className="src-card-link"
          href={props.hrefOf(guide)}
          onClick={(event) => {
            props.onOpen(guide, event)
          }}
        >
          {guide.guide.title}
        </a>
      </h3>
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

function Results({ found, props }: { found: FoundLink[]; props: HomeActions }) {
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
  const byGuide = new Map<string, { guide: GuideFile; items: FoundLink[] }>()
  for (const item of found) {
    const entry = byGuide.get(item.guide.path) ?? { guide: item.guide, items: [] }
    entry.items.push(item)
    byGuide.set(item.guide.path, entry)
  }
  const entries = [...byGuide.values()]
  return (
    <div className="src-groups">
      {groupGuides(entries.map((entry) => entry.guide)).map(({ group, guides }) => {
        const inGroup = guides
          .map((guide) => byGuide.get(guide.path))
          .filter((e) => e !== undefined)
        const links = inGroup.reduce((sum, entry) => sum + entry.items.length, 0)
        return (
          <GroupSection
            key={group?.id ?? ''}
            group={group}
            count={text.group.count(inGroup.length, links)}
          >
            <div className="src-results">
              {inGroup.map(({ guide, items }) => (
                <section key={guide.path} className="src-section">
                  <h3 className="src-section-title">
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
                  </h3>
                  <ul className="src-links">
                    {items.map((item) => (
                      <LinkRow
                        key={`${String(item.link.line)}:${item.link.url}`}
                        link={item.link}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </GroupSection>
        )
      })}
    </div>
  )
}
