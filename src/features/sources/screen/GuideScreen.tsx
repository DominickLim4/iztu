import { FilePen, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useId, useRef, useState, type MouseEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { Button, IconButton, MenuItem, MenuSeparator, MoreMenu, Notice } from '@/ui'
import { useEntrance } from '@/ui/motion'
import type { GuideFile } from '@/vault/sources'
import { guideLinks, type SourceLink, type SourceSection } from '@/vault/sources-format'
import type { SourceGroup } from '@/features/sources/groups'
import { filterGuide, guideFilters, toggleFilter, type LinkFilter } from '@/features/sources/model'
import { sourcesStrings as text } from '@/features/sources/strings'
import { GuideIcon } from './icons'
import { LinkRow, markerLabel } from './LinkRow'

export interface GuideScreenProps {
  headingRef: Ref<HTMLHeadingElement>
  guide: GuideFile
  /** The theme group it is shown in; null for "Outras". */
  group: SourceGroup | null
  /** Whether another guide exists to move a link to. */
  canMove: boolean
  homeHref: string
  onHome: (event: MouseEvent<HTMLAnchorElement>) => void
  onAddLink: () => void
  onEditGuide: () => void
  onOpenFile: () => void
  onTrash: () => void
  onEditLink: (link: SourceLink, section: SourceSection) => void
  onMoveLink: (link: SourceLink, by: -1 | 1) => void
  onMoveToGuide: (link: SourceLink) => void
  onRemoveLink: (link: SourceLink, section: SourceSection) => void
}

/** A category with fewer links than this has nothing worth filtering (unless a filter is on). */
const FILTER_FROM = 4

function filterLabel(filter: LinkFilter): string {
  return filter === 'free' ? text.filter.free : markerLabel(filter)
}

/**
 * One guide: the path "Fontes › group" and its name with the mark of its group's hue, what it is,
 * "Por onde começar" when it says where, a search and filters by marker (each with how many links
 * it keeps; they add up), then its links section by section, each with its "⋯" (edit, reorder,
 * move to another guide, delete). A section with nothing left under the filters goes away.
 */
export function GuideScreen({ headingRef, ...props }: GuideScreenProps) {
  const { guide } = props.guide
  const startId = useId()
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<ReadonlySet<LinkFilter>>(new Set())
  const total = guideLinks(guide).length
  const filtering = query.trim() !== '' || filters.size > 0
  // The filters it offers, and every filter that is on even if it no longer narrows anything (a
  // link deleted under it): what is on can always be turned off.
  const offered = guideFilters(guide)
  const pills = [
    ...offered,
    ...[...filters]
      .filter((filter) => !offered.some((each) => each.filter === filter))
      .map((filter) => ({
        filter,
        count: filterGuide(guide, '', new Set([filter]), markerLabel).count,
      })),
  ]
  // The tools stay while something is filtered, so a category that drops under FILTER_FROM links
  // never keeps a filter nobody can see or turn off.
  const tools = total >= FILTER_FROM || filtering
  const shown = filterGuide(guide, query, filters, markerLabel)
  // The sections rise in one after another when the guide opens. A search or a filter ends that at
  // once: the sections that come back after it are simply there.
  const [filtered, setFiltered] = useState(false)
  if (filtering && !filtered) setFiltered(true)
  const entering = useEntrance() && !filtered
  const groupName = props.group?.label ?? text.group.others

  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  // A button that clears goes away with what it cleared: the focus goes to the search, or to the
  // heading when the category is too small to keep the tools once nothing is filtered.
  const clear = (what: 'query' | 'all') => {
    flushSync(() => {
      setQuery('')
      if (what === 'all') setFilters(new Set())
    })
    ;(searchRef.current ?? rootRef.current?.querySelector<HTMLElement>('h1'))?.focus()
  }

  return (
    <div ref={rootRef} className="src src-guide" data-hue={props.group?.hue ?? 'none'}>
      <div className="src-guide-top">
        <nav className="src-path" aria-label={text.guide.path}>
          <a href={props.homeHref} onClick={props.onHome}>
            {text.guide.back}
          </a>
          <span className="src-path-sep" aria-hidden="true">
            ›
          </span>
          <span className="src-path-group">{groupName}</span>
        </nav>
        <header className="src-head">
          <div className="src-guide-heading">
            <span className="src-guide-icon" aria-hidden="true">
              <GuideIcon icon={guide.icon} />
            </span>
            <h1 ref={headingRef} tabIndex={-1}>
              {guide.title}
            </h1>
            <span className="src-count">{text.links(total)}</span>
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
            <MoreMenu label={text.guide.more(guide.title)}>
              <MenuItem icon={<Pencil aria-hidden="true" />} onSelect={props.onEditGuide}>
                {text.guide.edit}
              </MenuItem>
              <MenuItem icon={<FilePen aria-hidden="true" />} onSelect={props.onOpenFile}>
                {text.guide.openFile}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 aria-hidden="true" />} tone="danger" onSelect={props.onTrash}>
                {text.guide.trash}
              </MenuItem>
            </MoreMenu>
          </div>
        </header>
        {guide.about === '' ? null : <p className="src-lead">{guide.about}</p>}
      </div>

      <div className="src-guide-body" data-stagger={entering ? '' : undefined}>
        {guide.start === null || guide.start.text === '' ? null : (
          <section className="src-start" aria-labelledby={startId}>
            <h2 id={startId} className="src-start-title">
              {guide.start.title}
            </h2>
            {guide.start.text.split('\n').map((paragraph, index) => (
              <p key={`${String(index)}:${paragraph}`}>{paragraph}</p>
            ))}
          </section>
        )}

        {guide.problems.length === 0 ? null : (
          <Notice tone="warning">{text.guide.problems(guide.problems.length)}</Notice>
        )}

        {tools ? (
          <div
            className="src-tools src-guide-tools"
            role="search"
            aria-label={text.guide.filter.tools(guide.title)}
          >
            <div className="src-search">
              <Search className="src-search-icon" aria-hidden="true" />
              <label htmlFor={searchId} className="ui-visually-hidden">
                {text.guide.filter.search(guide.title)}
              </label>
              <input
                ref={searchRef}
                id={searchId}
                className="ui-input src-search-input"
                type="search"
                value={query}
                placeholder={text.guide.filter.placeholder}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  setQuery(event.target.value)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && query !== '') {
                    event.preventDefault()
                    setQuery('')
                  }
                }}
              />
              {query === '' ? null : (
                <IconButton
                  className="src-search-clear"
                  label={text.search.clear}
                  icon={<X aria-hidden="true" />}
                  onClick={() => {
                    clear('query')
                  }}
                />
              )}
            </div>
            {pills.length === 0 && !filtering ? null : (
              <div className="src-filters" role="group" aria-label={text.guide.filter.label}>
                {pills.map(({ filter, count }) => (
                  <button
                    key={filter}
                    type="button"
                    className="src-filter"
                    aria-pressed={filters.has(filter)}
                    onClick={() => {
                      setFilters(toggleFilter(filters, filter))
                    }}
                  >
                    {filterLabel(filter)}
                    <span className="src-filter-count" aria-hidden="true">
                      {count}
                    </span>
                    <span className="ui-visually-hidden">, {text.guide.filter.count(count)}</span>
                  </button>
                ))}
                {filtering ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      clear('all')
                    }}
                  >
                    {text.guide.filter.clear}
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
        <p className="ui-visually-hidden" role="status" aria-live="polite">
          {filtering ? text.guide.filter.shown(shown.count, total) : ''}
        </p>

        {total === 0 ? (
          <p className="src-state">{text.guide.emptyGuide}</p>
        ) : shown.count === 0 ? (
          <div className="src-state">
            <p>{text.guide.filter.none}</p>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                clear('all')
              }}
            >
              {text.guide.filter.clear}
            </Button>
          </div>
        ) : (
          shown.sections.map((section) => {
            // Reordering is by the section as written: off while a filter hides some of it.
            const whole = guide.sections.find((each) => each.line === section.line) ?? section
            return (
              <section
                key={`${section.title ?? ''}:${String(section.line)}`}
                className="src-section"
              >
                <h2 className="src-section-title">
                  {section.title ?? text.guide.untitled}
                  <span className="src-section-count">{text.links(section.links.length)}</span>
                </h2>
                <ul className="src-links">
                  {section.links.map((link, index) => (
                    <LinkRow
                      key={`${String(link.line)}:${link.url}`}
                      link={link}
                      actions={{
                        onEdit: () => {
                          props.onEditLink(link, whole)
                        },
                        onUp:
                          filtering || index === 0
                            ? null
                            : () => {
                                props.onMoveLink(link, -1)
                              },
                        onDown:
                          filtering || index === section.links.length - 1
                            ? null
                            : () => {
                                props.onMoveLink(link, 1)
                              },
                        onMove: props.canMove
                          ? () => {
                              props.onMoveToGuide(link)
                            }
                          : null,
                        onRemove: () => {
                          props.onRemoveLink(link, whole)
                        },
                      }}
                    />
                  ))}
                </ul>
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}
