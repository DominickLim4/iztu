import type { LocalStore, VaultPath } from '@/platform/types'
import type { ActivityInput, LessonDoneInput, RecordResult } from '@/vault'

/** What the activities drawn in notes need from the app around them; one per open vault. */
export interface ActivityServices {
  vaultId: string
  /** Device state (an exercise's code): never in the vault. */
  local: LocalStore
  /** Writes an answer or a run to the event log, through the device's outbox. */
  recordActivity: (input: ActivityInput) => Promise<RecordResult>
  /** Writes a finished lesson to the event log, through the device's outbox. */
  recordLessonDone: (input: LessonDoneInput) => Promise<RecordResult>
  /** Says something to a screen reader and on screen. */
  announce: (message: string, tone?: 'positive' | 'negative') => void
  /** Opens the note a link between notes in an activity's text points to, from note `from`. */
  openLink: (target: string, from: VaultPath, beside: boolean) => void
  /** Mod+Enter as the app shows it ('⌘↵'), for the exercise's run hint. */
  runShortcut: { label: string; aria: string }
}
