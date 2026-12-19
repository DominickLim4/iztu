import { ArrowDown, ArrowUp, ExternalLink, FolderInput, Pencil, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { MenuItem, MenuSeparator, MoreMenu } from '@/ui'
import { isKnownMarker, type SourceLink } from '@/vault/sources-format'
import { domainOf, sealOf } from '@/features/sources/model'
import { sourcesStrings as text } from '@/features/sources/strings'

export function markerLabel(marker: string): string {
  return isKnownMarker(marker) ? text.marker[marker] : marker
}

/** The seal a link shows instead of its site's icon: the site's first letter, in its hue. */
export function Seal({ url }: { url: string }) {
  const seal = sealOf(url)
  return (
    <span className="src-seal" data-hue={seal.hue} aria-hidden="true">
      {seal.letter}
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
 * One link: its seal, its name (a link to the site, in a new tab), the site, what it is for and its
 * markers; with `actions`, its "⋯" menu. `extra` goes after the site (the guide, in the search).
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
      <Seal url={link.url} />
      <div className="src-link-main">
        <p className="src-link-line">
          <a className="src-link-name" href={link.url} target="_blank" rel="noopener noreferrer">
            {link.name}
            <ExternalLink className="src-link-out" aria-hidden="true" />
            <span className="ui-visually-hidden">, {text.guide.opens(site)}</span>
          </a>
          <span className="src-link-site" translate="no">
            {site}
          </span>
          {extra}
        </p>
        {link.about === '' ? null : <p className="src-link-about">{link.about}</p>}
        <Markers markers={link.markers} />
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
