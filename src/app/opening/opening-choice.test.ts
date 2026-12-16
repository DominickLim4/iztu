import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { SETTINGS_PATH, readNavigationLayout } from '@/vault'
import { studyFieldOf } from '@/vault/study-field'
import { startModules } from '@/app/modules'
import { defaultNavLayout, hideArea, navLayoutOf } from '@/app/shell/nav-model'
import { saveOpeningChoice, withHiddenSet } from './opening-choice'

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

describe('the areas hidden all at once', () => {
  it('hides exactly the areas of the set, shows every other one, and never hides Início', () => {
    const before = navLayoutOf(hideArea(defaultNavLayout(), 'tasks'))
    const entries = withHiddenSet(before, new Set(['blog', 'problems', 'home', 'not-an-area']))
    const layout = navLayoutOf(entries)
    expect([...layout.hidden].sort()).toEqual(['blog', 'problems'])
    // Only the marks change: the order and the dividers stay.
    const names = (list: typeof entries) =>
      list.map((entry) => ('group' in entry ? entry.group : entry.area))
    expect(names(entries)).toEqual(names([...before.entries]))
    expect(navLayoutOf(withHiddenSet(layout, new Set())).hidden.size).toBe(0)
  })
})

describe('what the opening keeps of the answers', () => {
  it('hides the areas left unmarked and keeps the answer, in the vault’s settings', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(SETTINGS_PATH, JSON.stringify({ review: { newPerDay: 12 } }))
    await saveOpeningChoice(fs, { field: 'medicine', hidden: new Set(['problems', 'blog']) })

    const { entries } = await readNavigationLayout(fs)
    expect([...navLayoutOf(entries).hidden].sort()).toEqual(['blog', 'problems'])
    const file = JSON.parse((await fs.readText(SETTINGS_PATH)).text) as Record<string, unknown>
    expect(studyFieldOf(file)).toBe('medicine')
    expect(file['review']).toEqual({ newPerDay: 12 })
  })

  it('keeps the answer with every area shown when none is unmarked', async () => {
    const fs = createMemoryVaultFS()
    await saveOpeningChoice(fs, { field: 'software', hidden: new Set() })
    const { entries } = await readNavigationLayout(fs)
    expect(navLayoutOf(entries).hidden.size).toBe(0)
    const file = JSON.parse((await fs.readText(SETTINGS_PATH)).text) as Record<string, unknown>
    expect(studyFieldOf(file)).toBe('software')
  })

  it('fails, writing nothing, over a settings file it cannot read', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(SETTINGS_PATH, '{"review": ')
    await expect(
      saveOpeningChoice(fs, { field: 'general', hidden: new Set(['blog']) }),
    ).rejects.toThrow()
    expect((await fs.readText(SETTINGS_PATH)).text).toBe('{"review": ')
  })
})
