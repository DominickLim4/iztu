import { ChevronRight } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import type { MenuBarEntry, MenuBarItem } from './menu-bar-entries'
import './menu.css'
import './menubar.css'

// A menu that opens beside a box on screen (a sidebar's row) rather than under a trigger of its
// own: the box is given as a rectangle, and the menu opens to its right. It lists the same entries
// as the menu bar's menus (menu-bar-entries.ts): items that are places, submenus whose item is a
// place too, headings and rules. Whoever shows it decides when (hovering, a key) and where the
// keyboard goes when it closes; the menu itself never takes it back to its hidden anchor.

/** Why the menu asks to close: an entry was chosen, or it was dismissed (Esc, Left, outside). */
export type FlyoutClose = 'chosen' | 'dismissed'

export interface FlyoutMenuProps {
  /** The box it opens beside, in the viewport; null: closed. */
  anchor: DOMRect | null
  /** The menu's accessible name. */
  label: string
  /** Read when it opens, and again on each render while open. */
  entries: () => readonly MenuBarEntry[]
  /** 'keyboard' puts the keyboard on the first entry; otherwise it stays where it was. */
  openedBy: 'pointer' | 'keyboard'
  /** It asks to close; the caller closes it (anchor null). */
  onClose: (why: FlyoutClose) => void
  /** Closed: where the keyboard goes now is the caller's (`chosen`: an entry was chosen). */
  onClosed: (chosen: boolean) => void
  /** The pointer entered or left the menu or one of its submenus. */
  onPointerEnter: () => void
  onPointerLeave: (event: PointerEvent) => void
}

interface Hooks {
  enter: () => void
  leave: (event: PointerEvent) => void
  choose: (item: MenuBarItem) => void
}

const HooksContext = createContext<Hooks | null>(null)

function useHooks(): Hooks {
  const hooks = useContext(HooksContext)
  if (hooks === null) throw new Error('outside a FlyoutMenu')
  return hooks
}

function Label({ item }: { item: MenuBarItem }) {
  const named = item.name !== undefined
  return (
    <>
      <span className="ui-menu-label" aria-hidden={named ? true : undefined}>
        {item.label}
      </span>
      {item.meta === undefined ? null : (
        <span className="ui-menu-meta" aria-hidden={named ? true : undefined}>
          {item.meta}
        </span>
      )}
      {named ? <span className="ui-visually-hidden">{item.name}</span> : null}
    </>
  )
}

/** An item with a submenu: hovering or Right opens it; a click or Enter goes to its place. */
function SubItem({
  item,
}: {
  item: MenuBarItem & { children: NonNullable<MenuBarItem['children']> }
}) {
  const hooks = useHooks()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLDivElement>(null)
  return (
    <DropdownMenu.Sub open={open} onOpenChange={setOpen}>
      <DropdownMenu.SubTrigger
        ref={trigger}
        className="ui-menu-item ui-menu-sub-trigger"
        data-current={item.current === true ? '' : undefined}
        aria-current={item.current === true ? 'page' : undefined}
        {...(item.disabled === undefined ? {} : { disabled: item.disabled })}
        onClick={(event: MouseEvent<HTMLDivElement>) => {
          if (item.onActivate === undefined) return
          event.preventDefault()
          hooks.choose(item)
        }}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== 'Enter' || item.onActivate === undefined) return
          event.preventDefault()
          hooks.choose(item)
        }}
      >
        {item.icon}
        <Label item={item} />
        <ChevronRight className="ui-menu-sub-arrow" aria-hidden="true" />
      </DropdownMenu.SubTrigger>
      <DropdownMenu.Portal>
        <DropdownMenu.SubContent
          className="ui-menu ui-flyout"
          sideOffset={4}
          alignOffset={-6}
          collisionPadding={8}
          onPointerEnter={hooks.enter}
          onPointerLeave={hooks.leave}
          onEscapeKeyDown={(event) => {
            // Esc closes this level only (Radix would close every menu), back on its item.
            event.preventDefault()
            setOpen(false)
            trigger.current?.focus()
          }}
        >
          <Entries get={item.children} />
        </DropdownMenu.SubContent>
      </DropdownMenu.Portal>
    </DropdownMenu.Sub>
  )
}

function Entries({ get }: { get: () => readonly MenuBarEntry[] }) {
  const hooks = useHooks()
  return get().map((entry) => {
    if (entry.kind === 'separator') {
      return <DropdownMenu.Separator key={entry.id} className="ui-menu-separator" />
    }
    if (entry.kind === 'heading') {
      return (
        <DropdownMenu.Label
          key={entry.id}
          className="ui-menu-group-label"
          data-title={entry.title === true ? '' : undefined}
        >
          {entry.label}
        </DropdownMenu.Label>
      )
    }
    if (entry.children !== undefined) {
      return <SubItem key={entry.id} item={{ ...entry, children: entry.children }} />
    }
    return (
      <DropdownMenu.Item
        key={entry.id}
        className="ui-menu-item"
        data-current={entry.current === true ? '' : undefined}
        aria-current={entry.current === true ? 'page' : undefined}
        {...(entry.disabled === undefined ? {} : { disabled: entry.disabled })}
        onSelect={() => {
          hooks.choose(entry)
        }}
      >
        {entry.icon}
        <Label item={entry} />
      </DropdownMenu.Item>
    )
  })
}

/** The menu beside `anchor`: see the comment at the top of this file. */
export function FlyoutMenu({
  anchor,
  label,
  entries,
  openedBy,
  onClose,
  onClosed,
  onPointerEnter,
  onPointerLeave,
}: FlyoutMenuProps) {
  const chosen = useRef(false)
  const hooks = useMemo<Hooks>(
    () => ({
      enter: onPointerEnter,
      leave: onPointerLeave,
      choose: (item) => {
        chosen.current = true
        onClose('chosen')
        item.onActivate?.()
      },
    }),
    [onClose, onPointerEnter, onPointerLeave],
  )
  /**
   * Opened under the pointer, the keyboard stays where it was (a note being typed); opened from the
   * keyboard, it goes to the first item, as a menu bar's menu opened by an arrow. The content takes
   * `onOpenAutoFocus` (its focus scope's mount handler) though the dropdown's types leave it out;
   * it is passed through to it as is.
   */
  const keepFocus: object = {
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault()
      if (openedBy !== 'keyboard' || !(event.target instanceof HTMLElement)) return
      event.target.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')?.focus()
    },
  }
  return (
    <HooksContext value={hooks}>
      <DropdownMenu.Root
        open={anchor !== null}
        modal={false}
        onOpenChange={(open) => {
          if (!open) onClose('dismissed')
        }}
      >
        <DropdownMenu.Trigger asChild>
          {/* Where the menu is placed from: the box it belongs to, never focused nor pressed. */}
          <span
            className="ui-flyout-anchor"
            aria-hidden="true"
            tabIndex={-1}
            style={
              anchor === null
                ? undefined
                : {
                    top: anchor.top,
                    left: anchor.left,
                    width: anchor.width,
                    height: anchor.height,
                  }
            }
          />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="ui-menu ui-flyout"
            side="right"
            align="start"
            sideOffset={8}
            alignOffset={-6}
            collisionPadding={8}
            aria-label={label}
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            {...keepFocus}
            onCloseAutoFocus={(event) => {
              // Never back to the anchor, which takes no keyboard.
              event.preventDefault()
              onClosed(chosen.current)
              chosen.current = false
            }}
            onKeyDown={(event) => {
              // Left goes back to the row it opened from (Right in a submenu is the submenu's).
              if (
                event.key === 'ArrowLeft' &&
                !event.defaultPrevented &&
                event.target instanceof Node &&
                event.currentTarget.contains(event.target)
              ) {
                event.preventDefault()
                onClose('dismissed')
              }
            }}
          >
            <Entries get={entries} />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </HooksContext>
  )
}
