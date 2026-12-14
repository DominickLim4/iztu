import { describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { LocalStore } from '@/platform/types'
import {
  OLD_COURSE_READER_KEY,
  READING_WIDTH_KEY,
  parseReadingWidth,
  readingWidth,
} from './reading-width'

// "Confortável" or "Ampla": one choice on this device for the notes and the courses alike. Until
// 2026-12-14 the courses kept it inside their own preferences (`course-reader`, `width`): a device
// that chose there keeps its choice.

async function settled() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('parseReadingWidth', () => {
  it('reads what this version writes, and nothing else', () => {
    expect(parseReadingWidth({ v: 1, width: 'wide' })).toBe('wide')
    expect(parseReadingWidth({ v: 1, width: 'comfortable' })).toBe('comfortable')
    expect(parseReadingWidth({ v: 1, width: 'huge' })).toBeNull()
    expect(parseReadingWidth({ v: 2, width: 'wide' })).toBeNull()
    expect(parseReadingWidth('wide')).toBeNull()
    expect(parseReadingWidth(undefined)).toBeNull()
  })
})

describe('readingWidth', () => {
  it('is null until the device answers, then comfortable on a device that never chose', async () => {
    const { local } = createMemoryPlatform()
    const width = readingWidth(local)
    expect(width.getSnapshot()).toBeNull()
    await settled()
    expect(width.getSnapshot()).toBe('comfortable')
    expect(await local.get(READING_WIDTH_KEY)).toBeUndefined()
  })

  it('is one store per device, so the notes and the courses see the same choice', async () => {
    const { local } = createMemoryPlatform()
    const notes = readingWidth(local)
    const courses = readingWidth(local)
    expect(notes).toBe(courses)
    await settled()
    let heard = 0
    courses.subscribe(() => {
      heard++
    })
    await notes.set('wide')
    expect(courses.getSnapshot()).toBe('wide')
    expect(heard).toBe(1)
  })

  it('saves a choice before showing it, so a reload brings it back', async () => {
    const { local } = createMemoryPlatform()
    const width = readingWidth(local)
    await settled()
    const saving = width.set('wide')
    expect(width.getSnapshot()).toBe('comfortable')
    await saving
    expect(width.getSnapshot()).toBe('wide')
    expect(await local.get(READING_WIDTH_KEY)).toEqual({ v: 1, width: 'wide' })
  })

  it('takes the width a device chose on the course screen, and keeps it under the new key', async () => {
    const { local } = createMemoryPlatform()
    const old = { collapsed: true, width: 'wide', modules: { a: { b: true } } }
    await local.set(OLD_COURSE_READER_KEY, old)
    const width = readingWidth(local)
    await settled()
    expect(width.getSnapshot()).toBe('wide')
    expect(await local.get(READING_WIDTH_KEY)).toEqual({ v: 1, width: 'wide' })
    // The courses' own preferences are left as they were (an older version still reads them).
    expect(await local.get(OLD_COURSE_READER_KEY)).toEqual(old)
  })

  it('prefers the new key over the old one once there is a choice there', async () => {
    const { local } = createMemoryPlatform()
    await local.set(OLD_COURSE_READER_KEY, { width: 'wide' })
    await local.set(READING_WIDTH_KEY, { v: 1, width: 'comfortable' })
    const width = readingWidth(local)
    await settled()
    expect(width.getSnapshot()).toBe('comfortable')
  })

  it('works on the default when the device cannot be read, and still keeps a choice made', async () => {
    const { local: memory } = createMemoryPlatform()
    const failing: LocalStore = {
      get: () => Promise.reject(new Error('no device')),
      set: (key, value) => memory.set(key, value),
      delete: (key) => memory.delete(key),
    }
    const width = readingWidth(failing)
    await settled()
    expect(width.getSnapshot()).toBe('comfortable')
    expect(await memory.get(READING_WIDTH_KEY)).toBeUndefined()
    await width.set('wide')
    expect(width.getSnapshot()).toBe('wide')
    expect(await memory.get(READING_WIDTH_KEY)).toEqual({ v: 1, width: 'wide' })
  })

  it('shows a choice for this page even when the device refuses to save it', async () => {
    const { local: memory } = createMemoryPlatform()
    const refusing: LocalStore = {
      get: (key) => memory.get(key),
      set: () => Promise.reject(new Error('full')),
      delete: (key) => memory.delete(key),
    }
    const width = readingWidth(refusing)
    await settled()
    await width.set('wide')
    expect(width.getSnapshot()).toBe('wide')
  })
})
