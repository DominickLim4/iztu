import { LibraryBig } from 'lucide-react'
import { useMemo, type MouseEvent } from 'react'
import { placeHref, usePane, type Place } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useIndexData, useOpenVault } from '@/session'
import { readGuides } from '@/vault/sources'
import { guideLinks } from '@/vault/sources-format'
import { relatedGuides } from '@/vault/sources-match'
import { roadmapStrings as text } from './roadmap-strings'

// "Onde estudar": the guides of the person's fontes/ that speak of this roadmap (by its title and
// its category against each guide's name and subjects, see '@/vault/sources-match'), each a link
// to the guide, opened beside the roadmap. Nothing is written in the roadmap: the match is made
// again each time, so a guide made or renamed shows up on its own. No guide matches, no row.

function affectsGuides(changed: VaultPath[]): boolean {
  return changed.some((path) => path.toLowerCase().startsWith('fontes/'))
}

export function WhereToStudy({ title, category }: { title: string; category: string | null }) {
  const vault = useOpenVault()
  const pane = usePane()
  const read = useMemo(() => () => readGuides(vault.fs), [vault])
  const measured = useIndexData(read, affectsGuides)
  if (measured.status !== 'ready') return null
  const found = relatedGuides(
    measured.value.guides.map((file) => ({
      title: file.guide.title,
      tags: file.guide.tags,
      file,
    })),
    { title, tags: [], category },
    4,
  )
  if (found.length === 0) return null
  return (
    <nav className="rm-study" aria-label={text.study.label}>
      <span className="rm-study-label">
        <LibraryBig aria-hidden="true" />
        {text.study.label}
      </span>
      <ul className="rm-study-list">
        {found.map(({ file }) => {
          const place: Place = { name: 'item', path: file.path }
          const count = guideLinks(file.guide).length
          return (
            <li key={file.path}>
              <a
                className="rm-study-link"
                href={placeHref(place)}
                title={text.study.open(file.guide.title)}
                onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
                    return
                  }
                  event.preventDefault()
                  pane.go(place, { beside: true })
                }}
              >
                {file.guide.title}
                <span className="rm-study-count">{text.study.links(count)}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
