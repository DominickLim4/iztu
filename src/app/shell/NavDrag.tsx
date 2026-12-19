import { useEffect, useLayoutEffect, useRef } from 'react'
import { reducedMotion } from '@/ui/motion'
import { strings } from '@/app/strings'
import { useAnnounce } from './Announcer'
import { useNavLayoutEditor } from './nav-layout'
import { moveArea, placeOf, slotOf, type DropSlot } from './nav-drag-model'
import {
  PINNED_DESTINATION,
  areaLabel,
  navLayoutOf,
  type AreaId,
  type NavLayout,
} from './nav-model'
import './nav-drag.css'

// Dragging an area in the navigation to put it somewhere else, the sidebar's or the menu bar's:
// the mouse held on an area and moved past a few pixels picks it up; a copy follows the pointer
// along the bar, a line in the accent shows where it lands (a group shown by its title alone is
// outlined: it lands at the group's end), and releasing puts it there. Esc, or leaving the window,
// puts it back. A press that does not move is a click and goes to the area. The move is saved in
// the same list as "Áreas do app" (Configurações), which stays the way to do it from the keyboard,
// and is announced with Desfazer.
//
// Loaded apart from the first screen: nothing here is needed before the pointer goes down. It
// reads the bars from the page (the areas carry `data-area` in the sidebar and `data-menu` in the
// menu bar), never their names, so it works the same with icons alone.

const GROUP_LABELS = new Map<string, string>(Object.entries(strings.nav.groups))

/**
 * How far the copy sits past the pointer, along and across the bar: beside the line that shows
 * where the area lands, never over it.
 */
const GHOST_SHIFT = 12

/** How far the mouse moves, held down on an area, before the press becomes a drag. */
const PICK_UP_PX = 6

type Axis = 'x' | 'y'

interface Source {
  axis: Axis
  /** The bar the area is in: the sidebar's destinations, or the menu bar. */
  bar: HTMLElement
  item: HTMLElement
  area: AreaId
}

/** A place the area may land, at `at` on the bar's axis, drawn as `mark`. */
interface Target {
  slot: DropSlot
  at: number
  mark: { left: number; top: number; width: number; height: number; into: boolean }
}

function sourceOf(target: EventTarget | null): Source | null {
  if (!(target instanceof Element)) return null
  const link = target.closest<HTMLElement>('.app-sidebar .app-nav-destinations [data-area]')
  const sideBar = link?.closest<HTMLElement>('.app-nav-destinations')
  if (link != null && sideBar != null) {
    const area = link.dataset['area']
    return area === undefined || area === PINNED_DESTINATION
      ? null
      : { axis: 'y', bar: sideBar, item: link, area }
  }
  const trigger = target.closest<HTMLElement>('.app-menubar [data-menu][data-movable]')
  const menuBar = trigger?.closest<HTMLElement>('.app-menubar')
  if (trigger == null || menuBar == null || trigger.hasAttribute('data-overflow')) return null
  const area = trigger.dataset['menu']
  if (area === undefined || area === PINNED_DESTINATION || area.startsWith('group:')) return null
  return { axis: 'x', bar: menuBar, item: trigger, area }
}

/** The places of the sidebar: before each area of an open group, its end, and folded groups. */
function sidebarTargets(bar: HTMLElement): Target[] {
  const targets: Target[] = []
  for (const group of bar.querySelectorAll<HTMLElement>('.app-nav-group[data-group]')) {
    const id = group.dataset['group'] ?? ''
    if (group.hasAttribute('data-folded')) {
      const title = group.querySelector('.app-nav-group-label')?.getBoundingClientRect()
      if (title === undefined) continue
      targets.push({
        slot: { group: id, before: null },
        at: title.top + title.height / 2,
        mark: { ...boxOf(title), into: true },
      })
      continue
    }
    const items = [...group.querySelectorAll<HTMLElement>('[data-area]')]
    let above: DOMRect | null = null
    let box: DOMRect | null = null
    for (const item of items) {
      box = item.getBoundingClientRect()
      const area = item.dataset['area'] ?? ''
      if (area !== PINNED_DESTINATION) {
        const y = above === null ? box.top - 1 : (above.bottom + box.top) / 2
        targets.push({
          slot: { group: id, before: area },
          at: box.top,
          mark: { left: box.left, top: y - 1, width: box.width, height: 2, into: false },
        })
      }
      above = box
    }
    if (box !== null) {
      targets.push({
        slot: { group: id, before: null },
        at: box.bottom,
        mark: { left: box.left, top: box.bottom, width: box.width, height: 2, into: false },
      })
    }
  }
  return targets
}

/** The places of the menu bar, left to right; its group of each area comes from the layout. */
function menuBarTargets(bar: HTMLElement, layout: NavLayout): Target[] {
  const groupOf = new Map<string, string>()
  for (const group of layout.groups) for (const area of group.items) groupOf.set(area, group.id)
  const items = [...bar.querySelectorAll<HTMLElement>('[data-menu][data-movable]')].filter(
    (item) => !item.hasAttribute('data-overflow'),
  )
  const targets: Target[] = []
  items.forEach((item, index) => {
    const id = item.dataset['menu'] ?? ''
    const box = item.getBoundingClientRect()
    if (id.startsWith('group:')) {
      targets.push({
        slot: { group: id.slice('group:'.length), before: null },
        at: box.left + box.width / 2,
        mark: { ...boxOf(box), into: true },
      })
      return
    }
    const group = groupOf.get(id)
    if (group === undefined) return
    const previous = items[index - 1]
    const sameBefore =
      previous !== undefined && groupOf.get(previous.dataset['menu'] ?? '') === group
    if (id !== PINNED_DESTINATION) {
      const x = sameBefore ? (previous.getBoundingClientRect().right + box.left) / 2 : box.left - 1
      targets.push({
        slot: { group, before: id },
        at: box.left,
        mark: { left: x - 1, top: box.top, width: 2, height: box.height, into: false },
      })
    }
    const next = items[index + 1]
    if (next === undefined || groupOf.get(next.dataset['menu'] ?? '') !== group) {
      targets.push({
        slot: { group, before: null },
        at: box.right,
        mark: { left: box.right, top: box.top, width: 2, height: box.height, into: false },
      })
    }
  })
  return targets
}

function boxOf(rect: DOMRect) {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

function nearest(targets: readonly Target[], at: number): Target | null {
  let best: Target | null = null
  for (const target of targets) {
    if (best === null || Math.abs(target.at - at) < Math.abs(best.at - at)) best = target
  }
  return best
}

function sameSlot(a: DropSlot | null, b: DropSlot | null): boolean {
  return a !== null && b !== null && a.group === b.group && a.before === b.before
}

/** The copy that follows the pointer: the area as drawn, lifted, in its bar's styles. */
function makeGhost(source: Source): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = 'app-nav-drag-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  if (source.axis === 'x') {
    // A top item's look depends on the bar it is in (how it fits: icons, padding).
    ghost.classList.add(...source.bar.classList)
    const fit = source.bar.dataset['fit']
    if (fit !== undefined) ghost.dataset['fit'] = fit
  }
  const copy = source.item.cloneNode(true) as HTMLElement
  for (const element of [copy, ...copy.querySelectorAll('[id]')]) element.removeAttribute('id')
  copy.removeAttribute('aria-current')
  copy.removeAttribute('data-state')
  ghost.append(copy)
  const box = source.item.getBoundingClientRect()
  ghost.style.width = `${String(source.axis === 'y' ? box.width - GHOST_SHIFT : box.width)}px`
  document.body.append(ghost)
  return ghost
}

/**
 * Follows presses on the areas of the bars on screen and drags them. Renders nothing: what it draws
 * (the copy and the line) lives on the page only while a drag lasts.
 */
export function NavDrag() {
  const { layout, unreadable, arrange } = useNavLayoutEditor()
  const announce = useAnnounce()
  const latest = useRef({ layout, unreadable, arrange, announce })
  useLayoutEffect(() => {
    latest.current = { layout, unreadable, arrange, announce }
  })

  useEffect(() => {
    let press: { source: Source; x: number; y: number; id: number } | null = null
    let drag: {
      source: Source
      box: DOMRect
      ghost: HTMLElement
      line: HTMLElement
      slot: DropSlot | null
    } | null = null

    const swallowClick = () => {
      // The press that ended a drag is no click on the area under it.
      const swallow = (event: MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => {
        window.removeEventListener('click', swallow, { capture: true })
      }, 0)
    }

    const end = () => {
      press = null
      if (drag === null) return
      drag.ghost.remove()
      drag.line.remove()
      delete drag.source.item.dataset['navDragging']
      delete document.documentElement.dataset['navDrag']
      drag = null
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('selectstart', noSelecting, true)
      swallowClick()
    }

    const pickUp = (source: Source) => {
      const box = source.item.getBoundingClientRect()
      const line = document.createElement('div')
      line.className = 'app-nav-drag-line'
      line.setAttribute('aria-hidden', 'true')
      line.hidden = true
      document.body.append(line)
      drag = {
        source,
        box,
        ghost: makeGhost(source),
        line,
        slot: null,
      }
      source.item.dataset['navDragging'] = ''
      document.documentElement.dataset['navDrag'] = source.axis
      window.addEventListener('keydown', onKey, true)
      // The pointer passing over the note's text does not select it on its way.
      window.addEventListener('selectstart', noSelecting, true)
    }

    const follow = (x: number, y: number) => {
      if (drag === null) return
      const { source, box, ghost, line } = drag
      // The copy moves along the bar only, a little past the pointer and off the line.
      const left = source.axis === 'x' ? x + GHOST_SHIFT : box.left + GHOST_SHIFT
      const top = source.axis === 'y' ? y + GHOST_SHIFT / 2 : box.top + GHOST_SHIFT / 2
      ghost.style.transform = `translate(${String(left)}px, ${String(top)}px)`
      const targets =
        source.axis === 'y'
          ? sidebarTargets(source.bar)
          : menuBarTargets(source.bar, latest.current.layout)
      const target = nearest(targets, source.axis === 'y' ? y : x)
      drag.slot = target?.slot ?? null
      if (target === null) {
        line.hidden = true
        return
      }
      const { mark } = target
      const first = line.hidden
      line.hidden = false
      line.dataset['into'] = mark.into ? 'true' : 'false'
      line.style.width = `${String(mark.width)}px`
      line.style.height = `${String(mark.height)}px`
      // The line slides between places, except where it first shows and under reduced motion.
      line.dataset['still'] = first || reducedMotion() ? 'true' : 'false'
      line.style.transform = `translate(${String(mark.left)}px, ${String(mark.top)}px)`
    }

    const drop = () => {
      if (drag === null) return
      const { source, slot } = drag
      end()
      const { layout: now, arrange: save, announce: say } = latest.current
      const from = slotOf(now, source.area)
      if (slot === null || from === null || sameSlot(slot, from)) return
      const next = moveArea(now.entries, source.area, slot)
      if (next === null) return
      save(next)
      const place = placeOf(navLayoutOf(next), source.area)
      if (place === null) return
      const group = GROUP_LABELS.get(place.group) ?? place.group
      say(
        strings.navAreas.movedArea(areaLabel(source.area), group, place.position, place.total),
        'positive',
        {
          action: {
            label: strings.nav.undo,
            run: () => {
              const back = moveArea(latest.current.layout.entries, source.area, from)
              if (back !== null) latest.current.arrange(back)
            },
          },
        },
      )
    }

    function noSelecting(event: Event) {
      event.preventDefault()
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      end()
    }

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType === 'touch') return
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (drag !== null || latest.current.unreadable) return
      const source = sourceOf(event.target)
      press =
        source === null ? null : { source, x: event.clientX, y: event.clientY, id: event.pointerId }
    }

    const onMove = (event: PointerEvent) => {
      if (drag !== null) {
        if (event.pointerId !== press?.id) return
        // The button came up where the page did not hear it (outside the window): put it back.
        if ((event.buttons & 1) === 0) {
          end()
          return
        }
        event.preventDefault()
        follow(event.clientX, event.clientY)
        return
      }
      if (press?.id !== event.pointerId) return
      if ((event.buttons & 1) === 0) {
        press = null
        return
      }
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < PICK_UP_PX) return
      const { source } = press
      if (!source.item.isConnected) {
        press = null
        return
      }
      pickUp(source)
      follow(event.clientX, event.clientY)
    }

    const onUp = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return
      if (drag === null) {
        press = null
        return
      }
      drop()
    }

    const onCancel = () => {
      end()
    }

    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    window.addEventListener('blur', onCancel)
    return () => {
      end()
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
      window.removeEventListener('blur', onCancel)
    }
  }, [])

  return null
}
