import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { expectUntouched } from '@/vault/testing/fs-helpers'
import { SETTINGS_PATH, isSettingsUnreadableError } from './settings'
import { STUDY_FIELDS, studyFieldOf, writeStudyField } from './study-field'

async function fileOf(fs: ReturnType<typeof createMemoryVaultFS>): Promise<unknown> {
  return JSON.parse((await fs.readText(SETTINGS_PATH)).text)
}

describe('what the person studies, in the vault’s settings', () => {
  it('reads each answer the opening offers', () => {
    expect(STUDY_FIELDS).toEqual(['general', 'software', 'medicine'])
    for (const field of STUDY_FIELDS) {
      expect(studyFieldOf({ study: { field } })).toBe(field)
    }
  })

  it('reads anything else as no answer', () => {
    expect(studyFieldOf({})).toBeNull()
    expect(studyFieldOf({ study: 'medicine' })).toBeNull()
    expect(studyFieldOf({ study: ['medicine'] })).toBeNull()
    expect(studyFieldOf({ study: {} })).toBeNull()
    expect(studyFieldOf({ study: { field: 'law' } })).toBeNull()
    expect(studyFieldOf({ study: { field: 3 } })).toBeNull()
    expect(studyFieldOf({ study: { field: 'Medicine' } })).toBeNull()
  })

  it('writes the answer into a vault with no settings yet', async () => {
    const fs = createMemoryVaultFS()
    await writeStudyField(fs, 'medicine')
    expect(await fileOf(fs)).toEqual({ study: { field: 'medicine' } })
  })

  it('keeps every other key of the file and of its section, and replaces an earlier answer', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(
      SETTINGS_PATH,
      JSON.stringify({
        review: { newPerDay: 30 },
        study: { field: 'general', since: 'a later version' },
        navigation: { items: [{ group: 'today' }, { area: 'home' }] },
      }),
    )
    await writeStudyField(fs, 'software')
    expect(await fileOf(fs)).toEqual({
      review: { newPerDay: 30 },
      study: { field: 'software', since: 'a later version' },
      navigation: { items: [{ group: 'today' }, { area: 'home' }] },
    })
  })

  it('never writes over a settings file it cannot read', async () => {
    const fs = createMemoryVaultFS()
    await fs.write(SETTINGS_PATH, '{"review": {"newPerDay": 3')
    const error = await expectUntouched(fs, () =>
      writeStudyField(fs, 'general').catch((caught: unknown) => caught),
    )
    expect(isSettingsUnreadableError(error)).toBe(true)
  })
})
