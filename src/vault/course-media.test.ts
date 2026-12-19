import { describe, expect, it } from 'vitest'
import { isCourseImagePath } from './course-media'

describe('isCourseImagePath', () => {
  it("names the files in a course's assets folder, compared as the vault compares names", () => {
    expect(isCourseImagePath('courses/heap/assets/a.png')).toBe(true)
    expect(isCourseImagePath('Courses/heap/Assets/sub/b.svg')).toBe(true)
    expect(isCourseImagePath('courses/heap/a.png')).toBe(false)
    expect(isCourseImagePath('courses/assets/a.png')).toBe(false)
    expect(isCourseImagePath('attachments/heap/assets/a.png')).toBe(false)
  })
})
