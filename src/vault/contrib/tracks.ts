import { z } from 'zod'
import type { VaultPath } from '@/platform/types'
import { answer, type AreaFinding, type DomainContribution, type IndexView } from '@/vault/contrib'
import { isCoursePath } from '@/vault/course-format'
import { DRAWING_EXTENSION } from '@/vault/drawings'
import { byPath, titleOf } from '@/vault/indexer/picture'
import type {
  IndexedCourse,
  IndexedRoadmapNode,
  IndexedTrack,
  IndexedTrackItem,
} from '@/vault/indexer/types'
import { headingKey } from '@/vault/links'
import { basename, dirname, pathKey } from '@/vault/paths'
import { isProblemPath } from '@/vault/problem-format'
import { roadmapMarks, roadmapProgress, type RoadmapItemState } from '@/vault/roadmap-progress'
import { isTrackPath } from '@/vault/tracks'
import { COURSES_LIST } from './courses-queries'
import { TRACKS_LIST } from './tracks-queries'

// Roadmaps' part of the index: each roadmap (or old track) under tracks/ from its file
// (record.track), what each of its items points to and that thing's state (a problem's in the log,
// a course's lessons as Cursos answers them, a lesson done, a note studied), its blocks with the
// marks of the log, and the progress of the whole. It asks Cursos for the courses an item names.

/** What an item of a track says, as the index read it. */
interface TrackEntry {
  target: string
  heading?: string
  alias?: string
  text: string
  line: number
  node: string
}

/** What the items of every track are worked out against, read once per answer. */
interface Context {
  view: IndexView
  courses: ReadonlyMap<VaultPath, IndexedCourse>
  /** The notes marked as studied in the log, by id. */
  studied: ReadonlySet<string>
}

/** One item of a track: what it points to and its state from the log. */
function trackItem(context: Context, entry: TrackEntry, path: VaultPath | null): IndexedTrackItem {
  const item = trackItemOf(context, entry, path)
  if (entry.heading !== undefined && path !== null) {
    item.title = `${item.title} › ${entry.heading}`
  }
  return item
}

function trackItemOf(
  { view, courses, studied }: Context,
  entry: TrackEntry,
  path: VaultPath | null,
): IndexedTrackItem {
  const base = {
    target: entry.target,
    text: entry.text,
    line: entry.line,
    node: entry.node,
    path,
  }
  const item: IndexedTrackItem = {
    ...base,
    ...(entry.heading === undefined ? {} : { heading: entry.heading }),
    ...(entry.alias === undefined ? {} : { alias: entry.alias }),
    kind: 'unresolved',
    title: entry.alias ?? entry.target,
    status: 'none',
  }
  if (path === null) return item
  const note = view.notes().get(path)
  const record = note?.record
  if (note === undefined) {
    item.kind = path.toLowerCase().endsWith(DRAWING_EXTENSION) ? 'drawing' : 'file'
    item.title = titleOf(path)
    return item
  }
  const id = record?.problem?.id ?? record?.lesson?.id ?? record?.id
  if (id !== undefined) item.id = id
  if (isProblemPath(path)) {
    item.kind = 'problem'
    item.title = record?.problem?.title ?? basename(dirname(path))
    if (id === undefined) item.issue = 'the problem has no id'
    else {
      const status = view.progress().problems.get(id)?.status
      item.status = status === 'solved' ? 'done' : 'open'
      if (status === 'attempted') item.started = true
    }
  } else if (isCoursePath(path)) {
    const course = courses.get(path)
    item.kind = 'course'
    item.title = course?.title ?? basename(dirname(path))
    // A course (or a section of it) is done when every lesson of it is; one without lessons
    // never is.
    let lessons = course?.lessons ?? []
    if (entry.heading !== undefined && course !== undefined) {
      const wanted = headingKey(entry.heading)
      const module = course.modules.findIndex((name) => headingKey(name) === wanted)
      if (module === -1) {
        item.issue = `the course has no section "${entry.heading}"`
        return item
      }
      lessons = lessons.filter((lesson) => lesson.module === module)
    }
    const done = lessons.filter((lesson) => lesson.done).length
    item.lessons = { done, total: lessons.length }
    item.status = lessons.length > 0 && done === lessons.length ? 'done' : 'open'
    if (done > 0 && item.status === 'open') item.started = true
  } else if (record?.lesson !== undefined) {
    item.kind = 'lesson'
    item.title = record.lesson.title ?? titleOf(path)
    if (id === undefined) item.issue = 'the lesson has no id, so it cannot be marked done'
    else item.status = view.progress().courses.lessonsDone.has(id) ? 'done' : 'open'
  } else {
    item.kind = 'note'
    item.title = titleOf(path)
    if (id === undefined) item.issue = 'the note has no id, so it cannot be marked as studied'
    else item.status = studied.has(id) ? 'done' : 'open'
  }
  return item
}

async function trackList(view: IndexView): Promise<IndexedTrack[]> {
  const courses = new Map(
    (await view.ask(COURSES_LIST)).map((course): [VaultPath, IndexedCourse] => [
      course.path,
      course,
    ]),
  )
  const notes = view.notes()
  const paths = [...notes.keys()].sort(byPath)
  // A problem's or a course's folder, by its path and by its name: what an item may name.
  const folders = new Map<string, VaultPath>()
  for (const path of paths) {
    if (!isProblemPath(path) && !isCoursePath(path)) continue
    const dir = dirname(path)
    for (const key of [pathKey(dir), pathKey(basename(dir))])
      if (!folders.has(key)) folders.set(key, path)
  }
  const events = view.events()
  const studied = new Set<string>()
  for (const event of events) if (event.type === 'studied') studied.add(event.note)
  const marks = roadmapMarks(events)
  // The time of each track's latest block mark (a cleared one too): when it was last worked on.
  const markedAt = new Map<string, string>()
  for (const event of events) {
    if (event.type !== 'roadmap-node') continue
    const latest = markedAt.get(event.track)
    if (latest === undefined || event.at > latest) markedAt.set(event.track, event.at)
  }
  const context: Context = { view, courses, studied }
  const tracks: IndexedTrack[] = []
  for (const path of paths) {
    const note = notes.get(path)
    if (note === undefined || !isTrackPath(path)) continue
    const facts = note.record?.track
    const issues: IndexedTrack['issues'] = (facts?.issues ?? []).map((issue) => ({ ...issue }))
    if (note.issue !== undefined) issues.unshift({ field: 'file', message: note.issue.message })
    const items: IndexedTrackItem[] = []
    const repeated: IndexedTrack['repeated'] = []
    // Positions in `items`, by what an item points to (a file, or a heading of it).
    const byKey = new Map<string, number>()
    const blockItems = new Map<string, number[]>()
    const states = new Map<string, RoadmapItemState[]>()
    const itemTitles = new Map<string, string>()
    for (const entry of facts?.items ?? []) {
      const resolved =
        view.resolve(entry.target, path) ?? folders.get(pathKey(entry.target)) ?? null
      const file = resolved === null ? `?${pathKey(entry.target)}` : pathKey(resolved)
      const key = entry.heading === undefined ? file : `${file}#${headingKey(entry.heading)}`
      let at = byKey.get(key)
      if (at === undefined) {
        at = items.length
        byKey.set(key, at)
        items.push(trackItem(context, entry, resolved))
      } else repeated.push({ target: entry.target, line: entry.line })
      const item = items[at]
      const own = blockItems.get(entry.node) ?? []
      if (item !== undefined && !own.includes(at)) {
        own.push(at)
        blockItems.set(entry.node, own)
        states.set(entry.node, [...(states.get(entry.node) ?? []), item.status])
        if (!itemTitles.has(entry.node)) itemTitles.set(entry.node, item.title)
      }
    }
    const counted = items.filter((item) => item.status !== 'none')
    const next = counted.find((item) => item.status === 'open')
    const id = note.record?.id
    const blocks = facts?.nodes ?? []
    const format = facts?.format ?? 'track'
    // In a roadmap the items are references and the marks decide; in an old track, each block
    // is an item and goes by it.
    const progress = roadmapProgress(
      blocks.map((node) => ({ key: node.key, items: states.get(node.key) ?? [] })),
      (id === undefined ? undefined : marks.get(id)) ?? new Map(),
      format === 'track' ? 'items' : 'marks',
    )
    const track: IndexedTrack = {
      path,
      title: facts?.title ?? titleOf(path),
      items,
      repeated,
      done: counted.length - counted.filter((item) => item.status === 'open').length,
      total: counted.length,
      next: next === undefined ? null : { target: next.target, path: next.path, kind: next.kind },
      size: note.size,
      mtime: note.mtime,
      issues,
      format,
      nodes: blocks.map((node, index) => {
        const state = progress.nodes[index]
        const block: IndexedRoadmapNode = {
          key: node.key,
          title: format === 'track' ? (itemTitles.get(node.key) ?? node.title) : node.title,
          kind: node.kind,
          status: state?.status ?? null,
          source: state?.source ?? 'none',
          done: state?.done ?? 0,
          total: state?.total ?? 0,
          items: blockItems.get(node.key) ?? [],
        }
        if (node.parent !== undefined) block.parent = node.parent
        return block
      }),
      roadmap: {
        done: progress.done,
        doing: progress.doing,
        skipped: progress.skipped,
        total: progress.total,
        next: progress.next,
      },
    }
    if (id !== undefined) track.id = id
    const marked = id === undefined ? undefined : markedAt.get(id)
    if (marked !== undefined) track.markedAt = marked
    if (facts?.category !== undefined) track.category = facts.category
    tracks.push(track)
  }
  return tracks
}

/** Saúde dos dados' finding of a roadmap item that points to nothing ('track-item', a legacy id). */
export interface TrackItemFinding extends AreaFinding {
  readonly kind: 'track-item'
  readonly target: string
  readonly line: number
}

/** The items that point to nothing of every roadmap, by path, as Saúde dos dados lists them. */
export function trackItemFindings(
  tracks: readonly {
    path: VaultPath
    title: string
    items: readonly { target: string; line: number; kind: string }[]
  }[],
): TrackItemFinding[] {
  return [...tracks]
    .sort((a, b) => byPath(a.path, b.path))
    .flatMap((track) =>
      track.items
        .filter((item) => item.kind === 'unresolved')
        .map((item) => ({
          kind: 'track-item' as const,
          path: track.path,
          title: track.title,
          target: item.target,
          line: item.line,
        })),
    )
}

export const tracksContribution: DomainContribution = {
  id: 'tracks',
  needs: ['courses'],
  // A roadmap lives on its map, which shows its items; those pointing to nothing are its findings.
  health: {
    kinds: ['track-item'],
    ownsNote: { place: (path) => (isTrackPath(path) ? 'track' : null) },
    ownLinks: ['track'],
    findings: async (view) => trackItemFindings(await view.ask(TRACKS_LIST)),
  },
  // Each roadmap, by its file's name when it has no title, with its category.
  catalog: () => (path, note) => {
    const track = note.record?.track
    return isTrackPath(path)
      ? { kind: 'roadmap', path, title: track?.title ?? titleOf(path), context: track?.category }
      : undefined
  },
  queries: [answer(TRACKS_LIST, z.tuple([]), trackList)],
}
