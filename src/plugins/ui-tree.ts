import { z } from 'zod'
import { PLUGIN_LIMITS, fitsBytes } from './limits'

// The interface tree a plugin sends (`iztu.ui.show`), as it arrives in the app: the node types of
// version 1 only (api.d.ts), bounded in count, size and depth. The app draws it with its own
// components, as text; nothing in it becomes HTML. Images arrive as base64 and must start with
// the bytes of the format they claim (SVG, which can carry script, is not a format).

const NAME = /^[a-z][a-z0-9-]{0,39}$/u
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u

const MAGIC: Record<'png' | 'jpeg' | 'webp', (head: string) => boolean> = {
  png: (head) => head.startsWith('\x89PNG\r\n\x1a\n'),
  jpeg: (head) => head.startsWith('\xff\xd8\xff'),
  webp: (head) => head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP',
}

export type WireUiNode =
  | { type: 'stack' | 'row'; children: WireUiNode[] }
  | { type: 'heading'; level: 2 | 3 | 4; text: string }
  | { type: 'text'; text: string }
  | { type: 'list'; items: WireUiNode[]; ordered?: boolean }
  | { type: 'code'; text: string; language?: string }
  | { type: 'divider' }
  | { type: 'button'; label: string; action: string }
  | {
      type: 'field'
      name: string
      label: string
      kind: 'text' | 'number' | 'checkbox' | 'select'
      value?: string | number | boolean
      options?: { value: string; label: string }[]
    }
  | { type: 'link'; note: string; label?: string }
  | { type: 'image'; format: 'png' | 'jpeg' | 'webp'; bytes: string; alt: string }

const label = z.string().min(1).max(80)

const fieldSchema = z
  .strictObject({
    type: z.literal('field'),
    name: z.string().regex(NAME),
    label,
    kind: z.enum(['text', 'number', 'checkbox', 'select']),
    value: z.union([z.string().max(10_000), z.number(), z.boolean()]).optional(),
    options: z
      .array(z.strictObject({ value: z.string().max(100), label: z.string().max(100) }))
      .min(1)
      .max(100)
      .optional(),
  })
  .refine((field) => (field.kind === 'select') === (field.options !== undefined))
  .refine((field) => {
    if (field.value === undefined) return true
    if (field.kind === 'number') return typeof field.value === 'number'
    if (field.kind === 'checkbox') return typeof field.value === 'boolean'
    return typeof field.value === 'string'
  })

const imageSchema = z
  .strictObject({
    type: z.literal('image'),
    format: z.enum(['png', 'jpeg', 'webp']),
    bytes: z.string().min(4).regex(BASE64),
    alt: z.string().max(300),
  })
  .refine((image) => {
    if (!BASE64.test(image.bytes)) return false
    try {
      return MAGIC[image.format](atob(image.bytes.slice(0, 16)))
    } catch {
      return false
    }
  })

const nodeSchema: z.ZodType<WireUiNode> = z.lazy(() =>
  z.union([
    z.strictObject({ type: z.enum(['stack', 'row']), children: z.array(nodeSchema) }),
    z.strictObject({
      type: z.literal('heading'),
      level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      text: z.string().max(200),
    }),
    z.strictObject({ type: z.literal('text'), text: z.string().max(20_000) }),
    z.strictObject({
      type: z.literal('list'),
      items: z.array(nodeSchema),
      ordered: z.boolean().optional(),
    }),
    z.strictObject({
      type: z.literal('code'),
      text: z.string().max(100_000),
      language: z.string().max(32).optional(),
    }),
    z.strictObject({ type: z.literal('divider') }),
    z.strictObject({ type: z.literal('button'), label, action: z.string().regex(NAME) }),
    fieldSchema,
    z.strictObject({
      type: z.literal('link'),
      note: z.string().min(1).max(1024),
      label: z.string().max(200).optional(),
    }),
    imageSchema,
  ]),
) as z.ZodType<WireUiNode>

export type UiTreeCheck = { ok: true; tree: WireUiNode } | { ok: false; reason: string }

/**
 * Counts nodes and measures nesting without recursion, before the schema (which recurses) sees
 * the value: a tree too deep or too large is refused at no cost to the page's stack.
 */
function withinShape(value: unknown): string | null {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 1 }]
  let nodes = 0
  while (stack.length > 0) {
    const item = stack.pop()
    if (item === undefined) break
    if (typeof item.value !== 'object' || item.value === null) continue
    if (Array.isArray(item.value)) {
      for (const child of item.value as unknown[]) stack.push({ value: child, depth: item.depth })
      continue
    }
    nodes += 1
    if (nodes > PLUGIN_LIMITS.maxTreeNodes) {
      return `A interface passa de ${String(PLUGIN_LIMITS.maxTreeNodes)} elementos.`
    }
    if (item.depth > PLUGIN_LIMITS.maxTreeDepth) {
      return `A interface passa de ${String(PLUGIN_LIMITS.maxTreeDepth)} níveis.`
    }
    for (const child of Object.values(item.value)) {
      stack.push({ value: child, depth: item.depth + 1 })
    }
  }
  return null
}

/** Whether the tree holds a node a person acts on (a button, a field). */
function hasControls(tree: WireUiNode): boolean {
  const stack: WireUiNode[] = [tree]
  while (stack.length > 0) {
    const node = stack.pop()
    if (node === undefined) break
    if (node.type === 'button' || node.type === 'field') return true
    if (node.type === 'stack' || node.type === 'row') stack.push(...node.children)
    else if (node.type === 'list') stack.push(...node.items)
  }
  return false
}

/**
 * Reads a tree a plugin sent. `still`: a tree drawn in a note's fenced block, which shows and
 * answers nothing (no button, no field).
 */
export function readUiTree(
  value: unknown,
  { still = false }: { still?: boolean } = {},
): UiTreeCheck {
  const shape = withinShape(value)
  if (shape !== null) return { ok: false, reason: shape }
  if (!fitsBytes(JSON.stringify(value), PLUGIN_LIMITS.maxTreeBytes)) {
    return {
      ok: false,
      reason: `A interface passa de ${String(PLUGIN_LIMITS.maxTreeBytes / 1024)} KB.`,
    }
  }
  const parsed = nodeSchema.safeParse(value)
  if (!parsed.success) {
    return { ok: false, reason: 'A interface tem um elemento que a versão 1 não aceita.' }
  }
  if (still && hasControls(parsed.data)) {
    return { ok: false, reason: 'Um bloco numa nota não tem botões nem campos.' }
  }
  return { ok: true, tree: parsed.data }
}
