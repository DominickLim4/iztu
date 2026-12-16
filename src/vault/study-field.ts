import type { VaultFS } from '@/platform/types'
import { SettingsUnreadableError, sectionOf, updateSettingsFile, type JsonObject } from './settings'

// What the person said they study, when the opening asked (after the vault was created), in the
// vault's settings: `{ "study": { "field": "general" | "software" | "medicine" } }`. The opening
// writes it together with the areas it left on; nothing else reads it yet. Other keys of the file
// and of the section are kept; a version that does not know the section leaves it alone.

/** The answers the opening offers, in the order it offers them. */
export const STUDY_FIELDS = ['general', 'software', 'medicine'] as const

export type StudyField = (typeof STUDY_FIELDS)[number]

function isStudyField(value: unknown): value is StudyField {
  return (STUDY_FIELDS as readonly unknown[]).includes(value)
}

/** The answer kept in the file; null when there is none or it is not one of the answers. */
export function studyFieldOf(file: JsonObject): StudyField | null {
  const field = sectionOf(file, 'study')['field']
  return isStudyField(field) ? field : null
}

/**
 * Keeps the answer, over the version of the file just read (see updateSettingsFile); an unreadable
 * file is never written over (SettingsUnreadableError).
 */
export async function writeStudyField(fs: VaultFS, field: StudyField): Promise<void> {
  await updateSettingsFile(fs, (file, unreadable) => {
    if (unreadable) throw new SettingsUnreadableError()
    if (studyFieldOf(file) === field) return { next: null, result: undefined }
    return {
      next: { ...file, study: { ...sectionOf(file, 'study'), field } },
      result: undefined,
    }
  })
}
