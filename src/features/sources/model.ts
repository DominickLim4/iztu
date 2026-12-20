import { readingHost } from '@/vault'
import type { GuideFile } from '@/vault/sources'
import type { KnownMarker, SourceGuide, SourceLink, SourceSection } from '@/vault/sources-format'
import { foldTerm } from '@/vault/sources-match'

// What Fontes' screens show of the shelf: the filters by marker (on the page of every category and
// inside one, where each says how many links it has), the search, and the kind of each link (the
// small icon beside its name; the app fetches nothing from the site, not even its icon).

/** A filter: a marker, or "Gratuito" (whatever is not marked paid). */
export type LinkFilter = 'free' | KnownMarker

/** The filters of the page of every category, in the order they are offered. */
export const SOURCE_FILTERS = [
  'free',
  'pago',
  'pt',
  'prática',
  'curso',
  'vídeo',
  'livro',
  'interativo',
] as const satisfies readonly LinkFilter[]
export type SourceFilter = (typeof SOURCE_FILTERS)[number]

/** The filters inside a category, in the order they are offered (those its links have). */
export const GUIDE_FILTERS = [
  'free',
  'pago',
  'pt',
  'en',
  'curso',
  'vídeo',
  'livro',
  'prática',
  'interativo',
  'artigo',
  'guia',
] as const satisfies readonly LinkFilter[]

export function isSourceFilter(value: string): value is SourceFilter {
  return (SOURCE_FILTERS as readonly string[]).includes(value)
}

function passes(link: SourceLink, filter: LinkFilter): boolean {
  return filter === 'free' ? !link.markers.includes('pago') : link.markers.includes(filter)
}

/** Whether `link` passes every filter of `filters`. */
export function passesFilters(link: SourceLink, filters: ReadonlySet<LinkFilter>): boolean {
  for (const filter of filters) if (!passes(link, filter)) return false
  return true
}

/** "Gratuito" and "Pago" exclude each other: `filters` with `filter` turned on or off. */
export function toggleFilter<F extends LinkFilter>(
  filters: ReadonlySet<F>,
  filter: F,
): ReadonlySet<F> {
  const next = new Set(filters)
  if (next.has(filter)) next.delete(filter)
  else {
    next.add(filter)
    for (const other of next) {
      if ((filter === 'free' && other === 'pago') || (filter === 'pago' && other === 'free')) {
        next.delete(other)
      }
    }
  }
  return next
}

export interface FoundLink {
  guide: GuideFile
  section: string | null
  link: SourceLink
}

/** The site a link goes to: 'leetcode.com', 'youtube.com'. */
export function domainOf(url: string): string {
  return readingHost(url)
}

function wordsOf(query: string): string[] {
  return foldTerm(query)
    .split(' ')
    .filter((word) => word !== '')
}

function holds(
  words: readonly string[],
  link: SourceLink,
  context: readonly string[],
  markerLabel: (marker: string) => string,
): boolean {
  if (words.length === 0) return true
  const haystack = foldTerm(
    [
      link.name,
      link.about,
      domainOf(link.url),
      ...link.markers,
      ...link.markers.map(markerLabel),
      ...context,
    ].join(' '),
  )
  return words.every((word) => haystack.includes(word))
}

/**
 * The links of every guide that hold each word of `query` (in the name, the description, the
 * site, the markers, the section or the guide's title) and pass `filters`, guide by guide.
 */
export function findLinks(
  guides: readonly GuideFile[],
  query: string,
  filters: ReadonlySet<LinkFilter>,
  markerLabel: (marker: string) => string,
): FoundLink[] {
  const words = wordsOf(query)
  const found: FoundLink[] = []
  for (const guide of guides) {
    for (const section of guide.guide.sections) {
      for (const link of section.links) {
        if (!passesFilters(link, filters)) continue
        if (!holds(words, link, [section.title ?? '', guide.guide.title], markerLabel)) continue
        found.push({ guide, section: section.title, link })
      }
    }
  }
  return found
}

/** The kinds a link's icon shows, by the markers that name them. */
export const LINK_KINDS = [
  'curso',
  'vídeo',
  'livro',
  'prática',
  'interativo',
  'artigo',
  'guia',
] as const satisfies readonly KnownMarker[]
export type LinkKind = (typeof LINK_KINDS)[number]

/** The kind of a link: the first marker it has that names one, in the order written; or none. */
export function linkKind(link: SourceLink): LinkKind | null {
  for (const marker of link.markers) {
    if ((LINK_KINDS as readonly string[]).includes(marker)) return marker as LinkKind
  }
  return null
}

/**
 * The filters a category offers, each with how many of its links it keeps: only those that keep
 * some but not all of them (a filter that keeps every link would narrow nothing).
 */
export function guideFilters(guide: SourceGuide): { filter: LinkFilter; count: number }[] {
  const links = guide.sections.flatMap((section) => section.links)
  const offered: { filter: LinkFilter; count: number }[] = []
  for (const filter of GUIDE_FILTERS) {
    const count = links.filter((link) => passes(link, filter)).length
    if (count > 0 && count < links.length) offered.push({ filter, count })
  }
  return offered
}

/** A category as shown with a search and filters on: its sections with what is left in them. */
export function filterGuide(
  guide: SourceGuide,
  query: string,
  filters: ReadonlySet<LinkFilter>,
  markerLabel: (marker: string) => string,
): { sections: SourceSection[]; count: number } {
  const words = wordsOf(query)
  const sections: SourceSection[] = []
  let count = 0
  for (const section of guide.sections) {
    const links = section.links.filter(
      (link) =>
        passesFilters(link, filters) && holds(words, link, [section.title ?? ''], markerLabel),
    )
    if (links.length === 0) continue
    count += links.length
    sections.push(links.length === section.links.length ? section : { ...section, links })
  }
  return { sections, count }
}
