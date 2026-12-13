import {
  fileKindOf,
  getModules,
  type AnyModule,
  type SubjectTopic,
  type TypedNotes,
} from '@/kernel'
import type { VaultPath } from '@/platform/types'
import type { FocusSubject, VaultIndex } from '@/vault'
import { moduleFile, moduleNotePath, type Route } from './router'

// What a focus session started now is about (peça 13), for the module host: what the focused
// pane's route shows, as the module of that place says (its `subjects`, or the `subject` of a kind
// of file), else as a note, which is the app's own kind. The app names no area here: a problem, a
// lesson, a course, a drawing are their modules' to say.

/** The kinds of subject the app gives itself (no module's): a note. */
export const APP_SUBJECT_KINDS: readonly FocusSubject['kind'][] = ['note']

/** What names a subject: the titles of the typed notes. */
export type FocusCatalog = Pick<TypedNotes, 'get'>

/** A file's name without its extension: '.md', or that of the module's kind of file it is. */
function fileTitle(path: VaultPath): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const extension = fileKindOf(name)?.kind.extension ?? '.md'
  return name.toLowerCase().endsWith(extension) ? name.slice(0, -extension.length) : name
}

/** The name a subject goes by: its note's title, else its file's name, else its id. */
export function subjectLabel(subject: FocusSubject, catalog: FocusCatalog): string {
  if (subject.path !== undefined) return catalog.get(subject.path)?.title ?? fileTitle(subject.path)
  return subject.id ?? ''
}

/**
 * What a module answers, when it is a subject of one of the kinds it gives, with an id or a path;
 * null for no answer, another kind, or a failure.
 */
async function asked(
  definition: AnyModule,
  ask: () => Promise<FocusSubject | null> | undefined,
): Promise<FocusSubject | null> {
  let answer: FocusSubject | null | undefined
  try {
    answer = await ask()
  } catch {
    return null
  }
  if (answer == null || !(definition.subjects?.kinds ?? []).includes(answer.kind)) return null
  return answer.id === undefined && answer.path === undefined ? null : answer
}

/** A note's subject: the one the module keeping its top folder gives it, else the note itself. */
async function noteSubject(path: VaultPath, index: VaultIndex | null): Promise<FocusSubject> {
  const slash = path.indexOf('/')
  const owner = slash === -1 ? undefined : getModules().byFolder(path.slice(0, slash))
  const own =
    owner === undefined ? null : await asked(owner, () => owner.subjects?.note?.(path, index))
  if (own !== null) return own
  const id = (await index?.note(path).catch(() => null))?.id
  return id === undefined ? { kind: 'note', path } : { kind: 'note', id, path }
}

/** What the module of a module's route says a session there is about; null when it says none. */
async function placeSubject(route: Route, index: VaultIndex | null): Promise<FocusSubject | null> {
  if (route.name !== 'module') return null
  const definition = getModules().byId(route.module)
  const location = definition?.route?.location
  if (definition === undefined || location === undefined) return null
  return asked(definition, () =>
    definition.subjects?.at?.(location.parse(route.path, route.query), index),
  )
}

/**
 * What `route` shows, as a focus subject with its name: the subject its module gives the place; the
 * note the place is about (`pathOf`), or the note shown, as that note is (its module's subject, or
 * a note); the file of a module's kind that names its subject. Null when it shows none of these.
 */
export async function topicOfRoute(
  route: Route,
  catalog: FocusCatalog,
  index: VaultIndex | null,
): Promise<SubjectTopic | null> {
  const topic = (subject: FocusSubject): SubjectTopic => ({
    subject,
    label: subjectLabel(subject, catalog),
  })
  const own = await placeSubject(route, index)
  if (own !== null) return topic(own)
  const about = moduleNotePath(route) ?? (route.name === 'note' ? route.path : null)
  if (about !== null) return topic(await noteSubject(about, index))
  const file = moduleFile(route)
  const kind = file === null ? undefined : fileKindOf(file)?.kind.subject
  return file === null || kind === undefined ? null : topic({ kind, path: file })
}
