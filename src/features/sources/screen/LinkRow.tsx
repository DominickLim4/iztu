import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CirclePlay,
  Dumbbell,
  ExternalLink,
  FolderInput,
  Globe,
  GraduationCap,
  MousePointerClick,
  Newspaper,
  Pencil,
  Signpost,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { MenuItem, MenuSeparator, MoreMenu } from '@/ui'
import { isKnownMarker, type SourceLink } from '@/vault/sources-format'
import { domainOf, linkKind, type LinkKind } from '@/features/sources/model'
import { sourcesStrings as text } from '@/features/sources/strings'

export function markerLabel(marker: string): string {
  return isKnownMarker(marker) ? text.marker[marker] : marker
}

/** The icon of each kind of link; a link that names no kind gets the globe. */
const KIND_ICONS: Readonly<Record<LinkKind, LucideIcon>> = {
  curso: GraduationCap,
  vídeo: CirclePlay,
  livro: BookOpen,
  prática: Dumbbell,
  interativo: MousePointerClick,
  artigo: Newspaper,
  guia: Signpost,
}

/**
 * The kind of a link as a small outline icon, in the one tone of its group (never a colour of its
 * own). Decorative: the same kind is said in words by its marker.
 */
export function KindIcon({ link }: { link: SourceLink }) {
  const kind = linkKind(link)
  const Icon = kind === null ? Globe : KIND_ICONS[kind]
  return (
    <span className="src-kind" data-kind={kind ?? 'site'} aria-hidden="true">
      <Icon />
    </span>
  )
}

export function Markers({ markers }: { markers: readonly string[] }) {
  if (markers.length === 0) return null
  return (
    <ul className="src-markers" aria-label={text.linkDialog.markers}>
      {markers.map((marker) => (
        <li key={marker} className="src-marker" data-marker={marker}>
          {markerLabel(marker)}
        </li>
      ))}
    </ul>
  )
}

export interface LinkActions {
  onEdit: () => void
  onUp: (() => void) | null
  onDown: (() => void) | null
  onMove: (() => void) | null
  onRemove: () => void
}

/**
 * One link: the icon of its kind, its name (a link to the site, in a new tab), what it is for, then
 * the site in quiet text and its markers; with `actions`, its "⋯" menu. `extra` goes after the
 * name (the guide, in the search).
 */
export function LinkRow({
  link,
  actions,
  extra,
}: {
  link: SourceLink
  actions?: LinkActions
  extra?: ReactNode
}) {
  const site = domainOf(link.url)
  return (
    <li className="src-link">
      <KindIcon link={link} />
      <div className="src-link-main">
        <p className="src-link-line">
          <a className="src-link-name" href={link.url} target="_blank" rel="noopener noreferrer">
            {link.name}
            <ExternalLink className="src-link-out" aria-hidden="true" />
            <span className="ui-visually-hidden">, {text.guide.opens(site)}</span>
          </a>
          {extra}
        </p>
        {link.about === '' ? null : <p className="src-link-about">{link.about}</p>}
        <div className="src-link-meta">
          <span className="src-link-site" translate="no">
            {site}
          </span>
          <Markers markers={link.markers} />
        </div>
      </div>
      {actions === undefined ? null : (
        <MoreMenu label={text.link.more(link.name)} className="src-link-more">
          <MenuItem icon={<Pencil aria-hidden="true" />} onSelect={actions.onEdit}>
            {text.link.edit}
          </MenuItem>
          {actions.onUp === null ? null : (
            <MenuItem icon={<ArrowUp aria-hidden="true" />} onSelect={actions.onUp}>
              {text.link.up}
            </MenuItem>
          )}
          {actions.onDown === null ? null : (
            <MenuItem icon={<ArrowDown aria-hidden="true" />} onSelect={actions.onDown}>
              {text.link.down}
            </MenuItem>
          )}
          {actions.onMove === null ? null : (
            <MenuItem icon={<FolderInput aria-hidden="true" />} onSelect={actions.onMove}>
              {text.link.moveTo}
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem icon={<Trash2 aria-hidden="true" />} tone="danger" onSelect={actions.onRemove}>
            {text.link.remove}
          </MenuItem>
        </MoreMenu>
      )}
    </li>
  )
}
