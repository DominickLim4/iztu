import type { MouseEvent } from 'react'
import { placeHref, useModules } from '@/kernel'
import type { Route } from '@/app/router'
import { areaOf } from './nav-model'

// The way in outside the navigation's groups a module may declare (its `entry`: Perfil's chip),
// drawn where the shell draws it: at the foot of the sidebar and of the phone's menu, at the end of
// the menu bar's row. It leads to the module's first place, and is the page shown while the pane in
// focus shows one of the module's places. Nothing when no module has one.

export function OutsideEntry({
  route,
  className,
  onNavigate,
}: {
  /** The route on screen (the pane in focus). */
  route: Route
  /** A box around it, with this class (the menu bar's row); none when absent. */
  className?: string
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const { entry: declared } = useModules()
  if (declared === null) return null
  const { module, entry } = declared
  const { Entry } = entry
  const link = (
    <Entry
      href={placeHref({ name: 'module', module: module.id })}
      current={areaOf(route) === module.id}
      {...(onNavigate === undefined ? {} : { onNavigate })}
    />
  )
  return className === undefined ? link : <div className={className}>{link}</div>
}
