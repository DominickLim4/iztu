import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { placeHref } from '@/kernel'
import { withinFolders, type WireUiNode } from '@/plugins'
import { Button } from '@/ui'
import { pluginStrings as text } from './strings'

// A plugin's panel, drawn by the app from the tree the plugin sent (plan decision 7), already
// checked by the host (src/plugins/ui-tree.ts). Every text is drawn as text, never as HTML; a link
// opens only a note inside the folders the plugin may read; an image is drawn from its bytes through
// a blob: address, never SVG. Headings start at level 2: the frame's title is the panel's h1.

type FieldValue = string | number | boolean
type FieldNode = Extract<WireUiNode, { type: 'field' }>

/** Every field of the tree, with the value it starts with. */
function fieldsOf(tree: WireUiNode): Record<string, FieldValue> {
  const values: Record<string, FieldValue> = {}
  const walk = (node: WireUiNode) => {
    if (node.type === 'field') {
      values[node.name] =
        node.value ??
        (node.kind === 'checkbox'
          ? false
          : node.kind === 'select'
            ? (node.options?.[0]?.value ?? '')
            : '')
    } else if (node.type === 'stack' || node.type === 'row') {
      node.children.forEach(walk)
    } else if (node.type === 'list') {
      node.items.forEach(walk)
    }
  }
  walk(tree)
  return values
}

const TYPES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const

function PanelImage({ node }: { node: Extract<WireUiNode, { type: 'image' }> }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const binary = atob(node.bytes)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
    const url = URL.createObjectURL(new Blob([bytes], { type: TYPES[node.format] }))
    if (image.current !== null) image.current.src = url
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [node.bytes, node.format])
  return <img ref={image} className="plg-image" alt={node.alt} />
}

function Field({
  node,
  value,
  onChange,
}: {
  node: FieldNode
  value: FieldValue | undefined
  onChange: (value: FieldValue) => void
}) {
  const id = useId()
  if (node.kind === 'checkbox') {
    return (
      <label className="plg-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          onChange={(event) => {
            onChange(event.target.checked)
          }}
        />
        <span>{node.label}</span>
      </label>
    )
  }
  return (
    <div className="ui-field plg-field">
      <label className="ui-field-label" htmlFor={id}>
        {node.label}
      </label>
      {node.kind === 'select' ? (
        <select
          id={id}
          className="ui-input plg-select"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => {
            onChange(event.target.value)
          }}
        >
          {(node.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          className="ui-input"
          type={node.kind === 'number' ? 'number' : 'text'}
          autoComplete="off"
          spellCheck={node.kind === 'text'}
          value={typeof value === 'number' || typeof value === 'string' ? String(value) : ''}
          onChange={(event) => {
            const raw = event.target.value
            onChange(node.kind === 'number' ? (raw === '' ? '' : Number(raw)) : raw)
          }}
        />
      )}
    </div>
  )
}

export function PanelTree({
  tree,
  notesRead,
  onAction,
  headingOffset = 0,
}: {
  tree: WireUiNode
  notesRead: readonly string[]
  /** Without it, the tree has no buttons (a block in a note, checked by the host). */
  onAction?: (action: string, values: Record<string, FieldValue>) => void
  /**
   * Levels the tree's headings go down by: 0 in the panel (its frame's title is the h1), 1 on
   * Início (the frame's name is an h2), 2 in a note.
   */
  headingOffset?: number
}) {
  const initial = useMemo(() => fieldsOf(tree), [tree])
  const [values, setValues] = useState(initial)
  const [shown, setShown] = useState(tree)
  // A new tree from the plugin starts its fields at the values it sent.
  if (shown !== tree) {
    setShown(tree)
    setValues(initial)
  }

  const draw = (node: WireUiNode, key: number): ReactNode => {
    switch (node.type) {
      case 'stack':
        return (
          <div key={key} className="plg-stack">
            {node.children.map(draw)}
          </div>
        )
      case 'row':
        return (
          <div key={key} className="plg-row">
            {node.children.map(draw)}
          </div>
        )
      case 'heading': {
        const Heading = `h${String(Math.min(6, node.level + headingOffset))}` as
          'h2' | 'h3' | 'h4' | 'h5' | 'h6'
        return (
          <Heading key={key} className="plg-heading" data-level={node.level}>
            {node.text}
          </Heading>
        )
      }
      case 'text':
        return (
          <p key={key} className="plg-p">
            {node.text}
          </p>
        )
      case 'list': {
        const List = node.ordered === true ? 'ol' : 'ul'
        return (
          <List key={key} className="plg-ul">
            {node.items.map((item, index) => (
              <li key={index}>{draw(item, index)}</li>
            ))}
          </List>
        )
      }
      case 'code':
        return (
          <pre key={key} className="plg-code" translate="no">
            <code>{node.text}</code>
          </pre>
        )
      case 'divider':
        return <hr key={key} className="plg-divider" />
      case 'button':
        if (onAction === undefined) return null
        return (
          <span key={key} className="plg-button">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onAction(node.action, values)
              }}
            >
              {node.label}
            </Button>
          </span>
        )
      case 'field':
        return (
          <Field
            key={key}
            node={node}
            value={values[node.name]}
            onChange={(value) => {
              setValues((before) => ({ ...before, [node.name]: value }))
            }}
          />
        )
      case 'link': {
        const label = node.label ?? node.note.replace(/^.*\//u, '').replace(/\.md$/iu, '')
        const readable = /\.md$/iu.test(node.note) && withinFolders(node.note, notesRead)
        return readable ? (
          <a key={key} className="plg-link" href={placeHref({ name: 'note', path: node.note })}>
            {label}
          </a>
        ) : (
          <span key={key} className="plg-link-out">
            {label} <span className="plg-muted">({text.panel.outsideLink})</span>
          </span>
        )
      }
      case 'image':
        return <PanelImage key={key} node={node} />
    }
  }

  return <div className="plg-tree">{draw(tree, 0)}</div>
}
