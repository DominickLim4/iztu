import '@/ui/menubar.css'
import { routeHref, type Route } from '@/app/router'
import { strings } from '@/app/strings'
import { areaLabel, areaOf, areaRoute, defaultNavLayout, type NavLayout } from './nav-model'

/**
 * The menu bar's destinations as plain links, drawn like its top items: shown while the bar's own
 * code loads, and in its place if it cannot load (offline before it was ever fetched).
 */
export function MenuBarStandIn({
  route,
  layout = defaultNavLayout(),
  slim = false,
}: {
  route: Route
  /** The areas as the person arranged them (the menu bar's own props, which it stands in for). */
  layout?: NavLayout
  /** Enxuto: the names are left as the links' names only, for the moment the bar takes to come. */
  slim?: boolean
}) {
  const area = areaOf(route)
  return (
    <nav
      className="ui-menubar app-menubar"
      aria-label={strings.menubar.label}
      data-icons-only={slim ? '' : undefined}
    >
      {layout.groups
        .flatMap((group) => group.items)
        .map((name) => (
          <a
            key={name}
            href={routeHref(areaRoute(name))}
            className="ui-menubar-trigger"
            aria-current={area === name ? 'page' : undefined}
          >
            <span className="ui-menu-label">{areaLabel(name)}</span>
          </a>
        ))}
    </nav>
  )
}
