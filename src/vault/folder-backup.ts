/**
 * The rules of the automatic copy into a folder the person chose: what a copy is called, which
 * files are ours to remove, and when the next copy is due. Pure; the folder itself is reached
 * through the platform.
 */

import { ULID_PATTERN } from './vault'

export type BackupFrequency = 'daily' | 'weekly'

/** How many copies of a vault stay in the folder; its older ones that match the name are removed. */
export const BACKUP_KEEP = 10

/** How many characters of the vault id name its copies: the end of the ULID's random part. */
const TAG_LENGTH = 8

/** How a copy's name starts. */
const PREFIX = 'iztu'

/**
 * How it started while the app was called study-dom: those copies are still this vault's, so they
 * count among the ones kept and are removed in their turn. Nothing is ever named so again.
 */
const FORMER_PREFIX = 'study-dom'

const NAME = new RegExp(
  `^(${PREFIX}|${FORMER_PREFIX})-([0-9a-hjkmnp-tv-z]{8})-(\\d{4})-(\\d{2})-(\\d{2})\\.zip$`,
  'u',
)

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * What a copy's name says of its vault: the last TAG_LENGTH characters of the vault id, in lower
 * case (the random part of the ULID; the start is its creation time, much the same for two vaults
 * made the same day). RangeError for an id that is not a vault's.
 */
function backupTag(vaultId: string): string {
  if (!ULID_PATTERN.test(vaultId)) throw new RangeError('not a vault id')
  return vaultId.slice(-TAG_LENGTH).toLowerCase()
}

/**
 * iztu-<tag>-YYYY-MM-DD.zip, on the local calendar day of `at`, where <tag> stands for the
 * vault (see backupTag): two vaults copying into one folder (two computers sharing a synced folder,
 * or two browsers) never write over, or count, each other's copies.
 */
export function backupFileName(vaultId: string, at: Date): string {
  const date = `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  return `${PREFIX}-${backupTag(vaultId)}-${date}.zip`
}

/**
 * Whether `name` is exactly a copy's name for `vaultId`, with a real date, starting with PREFIX or
 * FORMER_PREFIX: the only files the app may ever remove from the folder. Anything else (another
 * vault's copy, a copy named before names said whose they were, an export, a renamed copy, a
 * temporary file) is not ours.
 */
export function isBackupFileName(name: string, vaultId: string): boolean {
  return copyDate(name, vaultId) !== null
}

/** The YYYY-MM-DD of a copy of `vaultId` (see isBackupFileName), or null for any other name. */
function copyDate(name: string, vaultId: string): string | null {
  const match = NAME.exec(name)
  if (match?.[2] !== backupTag(vaultId)) return null
  const [year, month, day] = [Number(match[3]), Number(match[4]), Number(match[5])]
  const date = new Date(year, month - 1, day)
  const real =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return real ? `${match[3] ?? ''}-${match[4] ?? ''}-${match[5] ?? ''}` : null
}

/**
 * The copies of `vaultId` to remove so that BACKUP_KEEP stay, newest first by the date in the
 * name (on one day, a PREFIX copy before a FORMER_PREFIX one). Only that vault's names that match
 * the pattern are considered, and `justWritten` is always kept.
 */
export function backupsToRemove(
  names: readonly string[],
  vaultId: string,
  justWritten: string,
  keep: number = BACKUP_KEEP,
): string[] {
  const others = [...new Set(names)]
    .flatMap((name) => {
      const date = name === justWritten ? null : copyDate(name, vaultId)
      return date === null ? [] : [{ name, date, former: name.startsWith(`${FORMER_PREFIX}-`) }]
    })
    .sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : Number(a.former) - Number(b.former),
    )
    .map((copy) => copy.name)
  return others.slice(Math.max(0, keep - 1))
}

const dayNumber = (at: Date) =>
  Math.round(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000)

/**
 * Daily: due on a calendar day without a copy. Weekly: due seven calendar days after the last one.
 * Always due when there was no copy, or when the last one is dated after `now`.
 */
export function isBackupDue(
  lastCopyAt: Date | null,
  now: Date,
  frequency: BackupFrequency,
): boolean {
  if (lastCopyAt === null) return true
  const days = dayNumber(now) - dayNumber(lastCopyAt)
  if (days < 0) return true
  return frequency === 'daily' ? days >= 1 : days >= 7
}
