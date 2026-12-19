import {
  BringToFront,
  Circle,
  Copy,
  Diamond,
  ExternalLink,
  Hand,
  Lock,
  LockOpen,
  MousePointer2,
  Redo2,
  SendToBack,
  Shapes,
  Spline,
  Square,
  Squircle,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { Kbd, Tooltip } from '@/ui'
import type { BoardColor, BoardEdge, BoardNode, FreeArrow } from '@/vault/board-format'
import { boardsStrings } from '@/features/boards/strings'
import { endsOfArrow, type Ends, type Route, type Shape, type StickySize } from './edit'
import { colorOf, kindOf } from './flow'
import { keyLabel, type MadeKind, type Tool } from './keys'
import type { TextLink } from './targets'

// The board's own controls, over the canvas: the tools on the left (one key each, shown in their
// tips) with undo and redo, and the properties of what is selected at the top (colour, size,
// shape, the arrows' look, lock, order, copy, delete, and what it opens). They come before the
// canvas in the page, so the keyboard meets them first: the tools are one tab stop (up and down
// move among them), each property one.

const text = boardsStrings.board

/** Up and down move the focus among the tools (the toolbar is one tab stop), Home and End too. */
function rove(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-rove]')].filter(
    (item) => !item.disabled,
  )
  const at = items.findIndex((item) => item === document.activeElement)
  if (at === -1) return
  event.preventDefault()
  event.stopPropagation()
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
  const target = items[next]
  if (target === undefined) return
  for (const item of items) item.tabIndex = item === target ? 0 : -1
  target.focus()
}

function Glyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}

function ToolButton({
  label,
  icon,
  shortcut,
  pressed,
  disabled,
  first,
  onClick,
}: {
  label: string
  icon: ReactNode
  shortcut: string
  pressed?: boolean
  disabled?: boolean
  first?: boolean
  onClick: () => void
}) {
  return (
    <Tooltip
      side="right"
      content={
        <>
          {label}
          <Kbd>{shortcut}</Kbd>
        </>
      }
    >
      <button
        type="button"
        className="bc-tool"
        data-rove=""
        tabIndex={first === true ? 0 : -1}
        aria-label={label}
        aria-keyshortcuts={shortcut}
        {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
      </button>
    </Tooltip>
  )
}

export interface ToolbarProps {
  tool: Tool
  readOnly: boolean
  apple: boolean
  canUndo: boolean
  canRedo: boolean
  onTool: (tool: Tool) => void
  onCreate: (kind: MadeKind) => void
  onUndo: () => void
  onRedo: () => void
}

/** The tools, on the left of the canvas. */
export function Toolbar(props: ToolbarProps) {
  const { tool, readOnly, apple } = props
  const t = text.tools
  return (
    <div className="bc-chrome bc-toolbar-place">
      <div
        className="bc-toolbar"
        role="toolbar"
        aria-label={t.label}
        aria-orientation="vertical"
        onKeyDown={rove}
      >
        <ToolButton
          label={t.select}
          icon={<MousePointer2 />}
          shortcut="V"
          pressed={tool === 'select'}
          first
          onClick={() => {
            props.onTool('select')
          }}
        />
        <ToolButton
          label={t.hand}
          icon={<Hand />}
          shortcut="H"
          pressed={tool === 'hand'}
          onClick={() => {
            props.onTool('hand')
          }}
        />
        <span className="bc-toolbar-rule" aria-hidden="true" />
        <ToolButton
          label={t.sticky}
          icon={<StickyNote />}
          shortcut="N"
          disabled={readOnly}
          onClick={() => {
            props.onCreate('sticky')
          }}
        />
        <ToolButton
          label={t.text}
          icon={<Type />}
          shortcut="T"
          disabled={readOnly}
          onClick={() => {
            props.onCreate('text')
          }}
        />
        <ToolButton
          label={t.shape}
          icon={<Shapes />}
          shortcut="S"
          disabled={readOnly}
          onClick={() => {
            props.onCreate('shape')
          }}
        />
        <ToolButton
          label={t.arrow}
          icon={<Spline />}
          shortcut="L"
          pressed={tool === 'arrow'}
          disabled={readOnly}
          onClick={() => {
            props.onTool(tool === 'arrow' ? 'select' : 'arrow')
          }}
        />
        <span className="bc-toolbar-rule" aria-hidden="true" />
        <ToolButton
          label={t.undo}
          icon={<Undo2 />}
          shortcut={keyLabel('Mod+Z', apple)}
          disabled={readOnly || !props.canUndo}
          onClick={props.onUndo}
        />
        <ToolButton
          label={t.redo}
          icon={<Redo2 />}
          shortcut={keyLabel('Mod+Shift+Z', apple)}
          disabled={readOnly || !props.canRedo}
          onClick={props.onRedo}
        />
      </div>
    </div>
  )
}

// ---- properties --------------------------------------------------------------------------------

interface Option<T extends string> {
  value: T
  label: string
  icon: ReactNode
}

/** One property as a row of choices (a radio group), each an icon with its name in a tip. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  /** null: the selection mixes values, none is checked. */
  value: T | null
  options: readonly Option<T>[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <RadioGroup.Root
      className={['bc-choice', className].filter(Boolean).join(' ')}
      aria-label={label}
      value={value ?? ''}
      orientation="horizontal"
      loop
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option !== undefined) onChange(option.value)
      }}
    >
      {options.map((option) => (
        <Tooltip key={option.value} content={option.label}>
          <RadioGroup.Item
            value={option.value}
            className="bc-choice-item"
            aria-label={option.label}
          >
            {option.icon}
          </RadioGroup.Item>
        </Tooltip>
      ))}
    </RadioGroup.Root>
  )
}

function PropButton({
  label,
  icon,
  pressed,
  onClick,
  tone,
}: {
  label: string
  icon: ReactNode
  pressed?: boolean
  onClick: () => void
  tone?: 'danger'
}) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        className="bc-prop"
        data-tone={tone}
        aria-label={label}
        {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
        onClick={onClick}
      >
        {icon}
      </button>
    </Tooltip>
  )
}

const COLORS = ['1', '2', '3', '4', '5', '6'] as const
type ColorChoice = (typeof COLORS)[number] | 'none'

function swatch(color: BoardColor | undefined): ReactNode {
  const hue = colorOf(color)
  return (
    <span
      className="bc-swatch"
      data-none={hue === null ? '' : undefined}
      style={hue === null ? undefined : ({ '--bc-hue': hue } as CSSProperties)}
      aria-hidden="true"
    />
  )
}

/** The one value all of them share; null when they differ (or there are none). */
function shared<T>(values: readonly T[]): T | null {
  if (values.length === 0) return null
  const [first] = values
  return values.every((value) => value === first) ? (first ?? null) : null
}

export interface PropertiesProps {
  nodes: readonly BoardNode[]
  arrows: readonly (BoardEdge | FreeArrow)[]
  links: readonly TextLink[]
  onColor: (color: BoardColor | undefined) => void
  onSize: (size: StickySize) => void
  onShape: (shape: Shape) => void
  onRoute: (route: Route) => void
  onEnds: (ends: Ends) => void
  onDash: (dash: boolean) => void
  onLock: (locked: boolean) => void
  onDuplicate: () => void
  onFront: () => void
  onBack: () => void
  onRemove: () => void
  /** Opens the file or link object selected; absent when it is not one. */
  onOpen?: () => void
  onOpenLink: (link: TextLink) => void
}

function routeOf(arrow: BoardEdge | FreeArrow): Route {
  return ('fromNode' in arrow ? arrow.iztu?.route : arrow.route) ?? 'curve'
}

function dashOf(arrow: BoardEdge | FreeArrow): boolean {
  return ('fromNode' in arrow ? arrow.iztu?.dash : arrow.dash) === true
}

/** The properties of what is selected, at the top of the canvas. */
export function Properties(props: PropertiesProps) {
  const { nodes, arrows } = props
  const p = text.properties
  const kinds = nodes.map(kindOf)
  const allSticky = nodes.length > 0 && kinds.every((kind) => kind === 'sticky')
  const allShapes = nodes.length > 0 && kinds.every((kind) => kind === 'shape')
  const colors = [...nodes.map((node) => node.color), ...arrows.map((arrow) => arrow.color)]
  const color = shared(colors.map((each) => each ?? 'none'))
  const colorOptions: Option<ColorChoice>[] = [
    ...(allSticky && arrows.length === 0
      ? []
      : [{ value: 'none' as const, label: p.none, icon: swatch(undefined) }]),
    ...COLORS.map((value) => ({ value, label: p.colors[value], icon: swatch(value) })),
  ]
  const locked = nodes.length > 0 && nodes.every((node) => node.iztu?.locked === true)
  const dashed = arrows.length > 0 && arrows.every(dashOf)

  return (
    <div className="bc-chrome bc-props-place">
      <div className="bc-props" role="group" aria-label={p.label}>
        <Choice
          label={p.color}
          className="bc-colors"
          value={
            color === null || !colorOptions.some((option) => option.value === color)
              ? null
              : (color as ColorChoice)
          }
          options={colorOptions}
          onChange={(value) => {
            props.onColor(value === 'none' ? undefined : value)
          }}
        />
        {allSticky ? (
          <Choice
            label={p.size}
            value={shared(nodes.map((node) => node.iztu?.size ?? null))}
            options={(['s', 'm', 'l'] as const).map((value) => ({
              value,
              label: p.sizes[value],
              icon: <span className="bc-size-mark">{value.toUpperCase()}</span>,
            }))}
            onChange={props.onSize}
          />
        ) : null}
        {allShapes ? (
          <Choice
            label={p.shape}
            value={shared(nodes.map((node) => node.iztu?.shape ?? 'rect'))}
            options={[
              { value: 'rect', label: p.shapes.rect, icon: <Square /> },
              { value: 'round', label: p.shapes.round, icon: <Squircle /> },
              { value: 'ellipse', label: p.shapes.ellipse, icon: <Circle /> },
              { value: 'diamond', label: p.shapes.diamond, icon: <Diamond /> },
              {
                value: 'parallelogram',
                label: p.shapes.parallelogram,
                icon: <Glyph d="M8 5h13l-5 14H3z" />,
              },
            ]}
            onChange={props.onShape}
          />
        ) : null}
        {arrows.length > 0 ? (
          <>
            <Choice
              label={p.route}
              value={shared(arrows.map(routeOf))}
              options={[
                { value: 'straight', label: p.routes.straight, icon: <Glyph d="M4 20 20 4" /> },
                { value: 'curve', label: p.routes.curve, icon: <Glyph d="M4 20C4 9 20 15 20 4" /> },
                { value: 'elbow', label: p.routes.elbow, icon: <Glyph d="M4 19h8V5h8" /> },
              ]}
              onChange={props.onRoute}
            />
            <Choice
              label={p.ends}
              value={shared(arrows.map(endsOfArrow))}
              options={[
                { value: 'none', label: p.endsOptions.none, icon: <Glyph d="M4 12h16" /> },
                {
                  value: 'end',
                  label: p.endsOptions.end,
                  icon: <Glyph d="M4 12h16M15 7l5 5-5 5" />,
                },
                {
                  value: 'both',
                  label: p.endsOptions.both,
                  icon: <Glyph d="M4 12h16M15 7l5 5-5 5M9 7l-5 5 5 5" />,
                },
              ]}
              onChange={props.onEnds}
            />
            <PropButton
              label={p.dash}
              icon={<Glyph d="M3 12h3M10.5 12h3M18 12h3" />}
              pressed={dashed}
              onClick={() => {
                props.onDash(!dashed)
              }}
            />
          </>
        ) : null}
        <span className="bc-props-rule" aria-hidden="true" />
        {nodes.length > 0 ? (
          <>
            <PropButton
              label={locked ? p.unlock : p.lock}
              icon={locked ? <Lock /> : <LockOpen />}
              pressed={locked}
              onClick={() => {
                props.onLock(!locked)
              }}
            />
            <PropButton label={p.duplicate} icon={<Copy />} onClick={props.onDuplicate} />
            <PropButton label={p.front} icon={<BringToFront />} onClick={props.onFront} />
            <PropButton label={p.back} icon={<SendToBack />} onClick={props.onBack} />
          </>
        ) : null}
        <PropButton label={p.remove} icon={<Trash2 />} tone="danger" onClick={props.onRemove} />
        {props.onOpen === undefined ? null : (
          <PropButton label={p.open} icon={<ExternalLink />} onClick={props.onOpen} />
        )}
        {props.links.length === 0 ? null : (
          <span className="bc-links" role="group" aria-label={p.links}>
            {props.links.map((link) => (
              <button
                key={link.kind === 'note' ? `n:${link.target}` : `w:${link.href}`}
                type="button"
                className="bc-link-chip"
                aria-label={p.openNamed(link.label)}
                onClick={() => {
                  props.onOpenLink(link)
                }}
              >
                <ExternalLink aria-hidden="true" />
                <span className="bc-link-chip-text">{link.label}</span>
              </button>
            ))}
          </span>
        )}
      </div>
    </div>
  )
}
