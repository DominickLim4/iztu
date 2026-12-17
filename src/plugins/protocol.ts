import { z } from 'zod'
import type { JsonValue, Note, NoteEntry, NoteQuery } from './api'
import { PLUGIN_METHODS, type FrameOut, type PluginMethod, type WorkerMessage } from './channel'
import { PLUGIN_LIMITS, fitsBytes } from './limits'
import { BLOCK_LANGUAGE, type PluginPermissions } from './manifest'
import { readUiTree, type WireUiNode } from './ui-tree'

// The page's checks of what comes from a plugin. The envelope is strict: a message that is not
// JSON, not one of the protocol's kinds, of an unknown method or above the size limit is
// malformed, and the host stops the plugin. Arguments are checked per method; a mistake there is
// answered with 'invalid' so that a person writing a plugin sees what was wrong.

const id = z
  .number()
  .int()
  .min(1)
  .max(2 ** 31)
const reason = z.string().max(2000)

const workerMessageSchema = z.union([
  z.strictObject({ t: z.literal('ready') }),
  z.strictObject({ t: z.literal('beat') }),
  z.strictObject({ t: z.literal('load-failed'), message: reason }),
  z.strictObject({
    t: z.literal('call'),
    id,
    method: z.enum(PLUGIN_METHODS),
    params: z.unknown().optional(),
  }),
  z.strictObject({ t: z.literal('result'), id, ok: z.literal(true) }),
  z.strictObject({ t: z.literal('result'), id, ok: z.literal(false), error: reason }),
  z.strictObject({ t: z.literal('rendered'), id, ok: z.literal(true), tree: z.unknown() }),
  z.strictObject({ t: z.literal('rendered'), id, ok: z.literal(false), error: reason }),
])

/** A worker message from its JSON text, or null when it is malformed. */
export function parseWorkerMessage(text: string): WorkerMessage | null {
  if (!fitsBytes(text, PLUGIN_LIMITS.maxMessageBytes)) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = workerMessageSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

const frameOutSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ready') }),
  z.strictObject({ kind: z.literal('worker'), data: z.string() }),
  z.strictObject({
    kind: z.literal('worker-failed'),
    reason: z.enum(['malformed', 'too-large', 'error']),
    message: reason,
  }),
  z.strictObject({
    kind: z.literal('probe'),
    findings: z
      .array(z.strictObject({ id: z.string().max(64), passed: z.boolean(), detail: reason }))
      .max(100),
  }),
])

/** A message of the frame (the app's own code, checked all the same), or null. */
export function parseFrameOut(value: unknown): FrameOut | null {
  const parsed = frameOutSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

const NAME = /^[a-z][a-z0-9-]{0,39}$/u
const path = z.string().min(1).max(1024)

const jsonValue: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(jsonValue),
    z.record(z.string(), jsonValue),
  ]),
)

const jsonWithin = (maxBytes: number) =>
  jsonValue.refine((value) => fitsBytes(JSON.stringify(value), maxBytes))

/** What each method takes, as the plugin sends it. */
export interface PluginParams {
  'commands.register': { name: string; title: string }
  'ui.show': { tree: WireUiNode }
  'ui.notify': { text: string }
  'notes.read': { path: string }
  'notes.list': { folder: string }
  'notes.query': NoteQuery
  'notes.write': { path: string; text: string; revision?: string }
  'log.append': { kind: string; data?: JsonValue }
  'settings.get': Record<string, never>
  'settings.set': { value: JsonValue }
  'home.show': { tree: WireUiNode }
  'blocks.register': { language: string }
}

/** What each method answers. */
export interface PluginResults {
  'commands.register': null
  'ui.show': null
  'ui.notify': null
  'notes.read': Note
  'notes.list': NoteEntry[]
  'notes.query': NoteEntry[]
  'notes.write': { revision: string }
  'log.append': null
  'settings.get': JsonValue
  'settings.set': null
  'home.show': null
  'blocks.register': null
}

const PARAMS: Record<PluginMethod, z.ZodType> = {
  'commands.register': z.strictObject({
    name: z.string().regex(NAME),
    title: z.string().min(1).max(80),
  }),
  'ui.show': z.strictObject({ tree: z.unknown() }),
  'ui.notify': z.strictObject({ text: z.string().min(1).max(500) }),
  'notes.read': z.strictObject({ path }),
  'notes.list': z.strictObject({ folder: z.string().max(1024) }),
  'notes.query': z.strictObject({
    text: z.string().max(200).optional(),
    tag: z.string().max(100).optional(),
    folder: z.string().max(1024).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  'notes.write': z.strictObject({
    path,
    text: z.string().max(PLUGIN_LIMITS.maxMessageBytes),
    revision: z.string().min(1).max(200).optional(),
  }),
  'log.append': z.strictObject({ kind: z.string().regex(NAME), data: jsonWithin(2048).optional() }),
  'settings.get': z.strictObject({}),
  'settings.set': z.strictObject({ value: jsonWithin(64 * 1024) }),
  'home.show': z.strictObject({ tree: z.unknown() }),
  'blocks.register': z.strictObject({ language: z.string().regex(BLOCK_LANGUAGE) }),
}

export type ParamsCheck<M extends PluginMethod> =
  { ok: true; value: PluginParams[M] } | { ok: false; message: string }

export function parseParams<M extends PluginMethod>(method: M, params: unknown): ParamsCheck<M> {
  const parsed = PARAMS[method].safeParse(params)
  if (!parsed.success) return { ok: false, message: `Argumentos inválidos para ${method}.` }
  if (method === 'ui.show' || method === 'home.show') {
    const tree = readUiTree((parsed.data as { tree: unknown }).tree)
    return tree.ok
      ? { ok: true, value: { tree: tree.tree } as PluginParams[M] }
      : { ok: false, message: tree.reason }
  }
  return { ok: true, value: parsed.data as PluginParams[M] }
}

/** Whether `permissions` let a plugin call `method`. Notifications need none. */
export function isGranted(method: PluginMethod, permissions: PluginPermissions): boolean {
  switch (method) {
    case 'commands.register':
      return permissions.commands === true
    case 'ui.show':
      return permissions.panel === true
    case 'ui.notify':
      return true
    case 'notes.read':
    case 'notes.list':
    case 'notes.query':
      return (permissions.notesRead?.length ?? 0) > 0
    case 'notes.write':
      return (permissions.notesWrite?.length ?? 0) > 0
    case 'log.append':
      return permissions.log === true
    case 'settings.get':
    case 'settings.set':
      return permissions.settings === true
    case 'home.show':
      return permissions.home === true
    case 'blocks.register':
      return (permissions.blocks?.length ?? 0) > 0
  }
}
