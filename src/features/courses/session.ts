import { useEffect, useMemo } from 'react'
import type { VaultPath } from '@/platform/types'
import { useSession, type Session } from '@/session'
import { mountedFs } from '@/session/mounted'
// By its own path, not the barrel: re-exported there, it would be in the first load (with the
// vault's course media checks) for the sake of a screen loaded on demand.
import { createSharedImageUrls, type ImageUrls, type SharedImageUrls } from '@/session/image-urls'
import {
  COURSE_FILE,
  addCourseLesson,
  addCourseModule,
  joinPath,
  linkCourseLesson,
  moveCourseLesson,
  moveCourseModule,
  readCourseImage,
  removeCourseLesson,
  removeCourseModule,
  renameCourseLesson,
  renameCourseModule,
  storeCourseImage,
  undoRemoveCourseLesson,
  updateCourseInfo,
  writeCourseLessonFile,
  type AddLessonResult,
  type CourseEditOptions,
  type CourseEditFailure,
  type CourseEditResult,
  type CourseInfoChange,
  type NewCourseLesson,
  type RemovedLesson,
  type RemovedLessonFile,
  type StoredCourseImage,
} from '@/vault'

// Editing a course's structure and its lesson images from the course screen, bound to the open
// vault. Every operation first saves what an open editor holds for the files it writes (course.md,
// and the lesson a rename or a removal touches) and stops ('unsaved') when that text could not be
// saved, so an edit never races a buffer. Imported by the course screen, which is loaded on
// demand.

export interface CourseEditor {
  addLesson(lesson: NewCourseLesson, options?: CourseEditOptions): Promise<AddLessonResult>
  /** Links a lesson file of the course folder that addLesson created but could not link. */
  linkLesson(
    lesson: NewCourseLesson & { path: VaultPath },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult<{ target: string }>>
  /** `path`: the lesson's file as the screen knows it, so an open editor saves it first. */
  renameLesson(
    change: { target: string; title: string; path?: VaultPath | null },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult<{ lesson: VaultPath | null }>>
  moveLesson(
    move: { target: string; module: number; position: number },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult>
  removeLesson(
    remove: { target: string; path?: VaultPath | null },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult<{ undo: RemovedLesson; file: RemovedLessonFile }>>
  undoRemoveLesson(undo: RemovedLesson): Promise<CourseEditResult<{ path: VaultPath | null }>>
  addModule(
    module: { name: string; position: number },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult>
  /** `module`: the heading the screen shows at `index`; refused ('not-found') once it moved. */
  renameModule(
    module: { index: number; module?: string; name: string },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult>
  moveModule(
    move: { from: number; module?: string; to: number },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult>
  removeModule(
    module: { index: number; module?: string },
    options?: CourseEditOptions,
  ): Promise<CourseEditResult<{ into: number; lessons: number }>>
  updateInfo(change: CourseInfoChange, options?: CourseEditOptions): Promise<CourseEditResult>
  /** Writes the file of a pending lesson (see writeCourseLessonFile); the outline stays. */
  writeLessonFile(lesson: {
    target: string
    title: string
  }): Promise<{ kind: 'saved'; path: VaultPath } | CourseEditFailure>
  /** Stores an image for the lesson at `from` (see storeCourseImage); nothing to save first. */
  storeImage(bytes: Uint8Array, fileName: string, from?: VaultPath): Promise<StoredCourseImage>
}

const unsaved = { kind: 'refused', reason: 'unsaved' } as const

/**
 * The course editor of the course in `dir` ('courses/<folder>') over `session`'s open vault, with
 * the device's mounts shown inside it: a mounted course is never written (VaultFsError 'read-only').
 */
export function createCourseEditor(
  session: Pick<Session, 'vaultFs' | 'mounts' | 'flushPending'>,
  dir: VaultPath,
): CourseEditor {
  const coursePath = joinPath(dir, COURSE_FILE)
  const fs = () => {
    const open = mountedFs(session)
    if (open === null) throw new Error('the course editor needs an open vault')
    return open
  }
  /** Saves open editors of course.md and `lesson`; false when some text could not be saved. */
  const saved = async (lesson?: VaultPath | null): Promise<boolean> => {
    const course = await session.flushPending(coursePath)
    const own = lesson === undefined || lesson === null ? true : await session.flushPending(lesson)
    return course && own
  }
  return {
    async addLesson(lesson, options) {
      return (await saved()) ? addCourseLesson(fs(), dir, lesson, options) : unsaved
    },
    async linkLesson(lesson, options) {
      return (await saved()) ? linkCourseLesson(fs(), dir, lesson, options) : unsaved
    },
    async renameLesson({ path, ...change }, options) {
      return (await saved(path)) ? renameCourseLesson(fs(), dir, change, options) : unsaved
    },
    async moveLesson(move, options) {
      return (await saved()) ? moveCourseLesson(fs(), dir, move, options) : unsaved
    },
    async removeLesson({ path, ...remove }, options) {
      return (await saved(path)) ? removeCourseLesson(fs(), dir, remove, options) : unsaved
    },
    async undoRemoveLesson(undo) {
      return (await saved()) ? undoRemoveCourseLesson(fs(), undo) : unsaved
    },
    async addModule(module, options) {
      return (await saved()) ? addCourseModule(fs(), dir, module, options) : unsaved
    },
    async renameModule(module, options) {
      return (await saved()) ? renameCourseModule(fs(), dir, module, options) : unsaved
    },
    async moveModule(move, options) {
      return (await saved()) ? moveCourseModule(fs(), dir, move, options) : unsaved
    },
    async removeModule(module, options) {
      return (await saved()) ? removeCourseModule(fs(), dir, module, options) : unsaved
    },
    async updateInfo(change, options) {
      return (await saved()) ? updateCourseInfo(fs(), dir, change, options) : unsaved
    },
    writeLessonFile(lesson) {
      return writeCourseLessonFile(fs(), dir, lesson)
    },
    storeImage(bytes, fileName, from) {
      return storeCourseImage(fs(), dir, bytes, fileName, from)
    },
  }
}

/** The course editor of the course in `dir`, for the open vault. */
export function useCourseEditor(dir: VaultPath): CourseEditor {
  const session = useSession()
  return useMemo(() => createCourseEditor(session, dir), [session, dir])
}

/**
 * URLs for the images of a course's lessons, shown by the lesson editor: each read with
 * every check of readCourseImage, so an image that is not allowed is never drawn. Shared between views and revoked once none shows them; a refused image rejects
 * with its problem.
 */
export function createCourseImageLoader(
  session: Pick<Session, 'vaultFs' | 'mounts'>,
): SharedImageUrls {
  return createSharedImageUrls(async (path) => {
    const fs = mountedFs(session)
    if (fs === null) throw new Error('no open vault')
    const read = await readCourseImage(fs, path)
    if ('problem' in read) throw new Error(read.problem.code)
    return { bytes: read.file.bytes, type: read.file.type }
  })
}

/** createCourseImageLoader for the open vault, let go of when the view leaves. */
export function useCourseImageLoader(): ImageUrls {
  const session = useSession()
  const images = useMemo(() => createCourseImageLoader(session), [session])
  useEffect(
    () => () => {
      images.dispose()
    },
    [images],
  )
  return images
}
