import type { ReactNode } from 'react'
import { areaIcon, type NavLayout } from '@/app/shell/nav-model'

/** The icon of each area the layout shows, for the menus that list them. */
export function iconsOf(layout: NavLayout): Readonly<Record<string, ReactNode>> {
  return Object.fromEntries(
    layout.groups
      .flatMap((group) => group.items)
      .map((name) => {
        const Icon = areaIcon(name)
        return [name, <Icon key={name} aria-hidden="true" />]
      }),
  )
}
