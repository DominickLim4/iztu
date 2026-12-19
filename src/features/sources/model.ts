import { hueFor, readingHost, type Hue } from '@/vault'
import type { GuideFile } from '@/vault/sources'
import type { SourceLink } from '@/vault/sources-format'
import { foldTerm } from '@/vault/sources-match'

// What Fontes' page shows of the shelf: the filters by marker, the search over every link, and the
// seal each link gets instead of a site's icon (the app fetches nothing): the first letter of its
// domain, in a hue of the theme chosen by the domain, so a platform's links look alike.

/** The filters of the page, in the order they are offered. */
export const SOURCE_FILTERS = [
  'free',
  'pago',
  'pt',
  'prática',
  'curso',
  'vídeo',
  'livro',
  'interativo',
] as const
export type SourceFilter = (typeof SOURCE_FILTERS)[number]

export function isSourceFilter(value: string): value is SourceFilter {
  return (SOURCE_FILTERS as readonly string[]).includes(value)
}

/** Whether `link` passes every filter of `filters`. */
export function passesFilters(link: SourceLink, filters: ReadonlySet<SourceFilter>): boolean {
  for (const filter of filters) {
    if (filter === 'free' ? link.markers.includes('pago') : !link.markers.includes(filter)) {
      return false
    }
  }
  return true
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

/**
 * The links of every guide that hold each word of `query` (in the name, the description, the
 * site, the markers, the section or the guide's title) and pass `filters`, guide by guide.
 */
export function findLinks(
  guides: readonly GuideFile[],
  query: string,
  filters: ReadonlySet<SourceFilter>,
  markerLabel: (marker: string) => string,
): FoundLink[] {
  const words = foldTerm(query)
    .split(' ')
    .filter((word) => word !== '')
  const found: FoundLink[] = []
  for (const guide of guides) {
    for (const section of guide.guide.sections) {
      for (const link of section.links) {
        if (!passesFilters(link, filters)) continue
        if (words.length > 0) {
          const haystack = foldTerm(
            [
              link.name,
              link.about,
              domainOf(link.url),
              ...link.markers,
              ...link.markers.map(markerLabel),
              section.title ?? '',
              guide.guide.title,
            ].join(' '),
          )
          if (!words.every((word) => haystack.includes(word))) continue
        }
        found.push({ guide, section: section.title, link })
      }
    }
  }
  return found
}

/** The seal of a link: the first letter or digit of its site, and the site's hue. */
export function sealOf(url: string): { letter: string; hue: Hue } {
  const site = domainOf(url)
  const letter = /[\p{L}\p{N}]/u.exec(site)?.[0]?.toUpperCase() ?? '·'
  return { letter, hue: hueFor(site) }
}
