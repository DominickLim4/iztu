// What a kept vault is called on screen: the name the person gave it on this device or, without
// one, the name of its folder (on a computer) or a name from the day it was created (in the
// browser). Two vaults never show the same label: the hour, and then a number, tell apart the ones
// made the same day; a number, two folders of one name.

/** The longest name a vault can have, in characters. */
export const VAULT_NAME_MAX = 60

const day = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const hour = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

export interface Labelled {
  readonly id: string
  readonly name: string | null
  readonly createdAt: string | null
  /** Computer: the folder's own name. */
  readonly folderName?: string | undefined
}

function createdOn(createdAt: string | null): Date | null {
  if (createdAt === null) return null
  const date = new Date(createdAt)
  return Number.isNaN(date.getTime()) ? null : date
}

/** The name of a vault without one: "Cofre de 13 de dezembro de 2026". */
export function derivedVaultName(createdAt: string | null, withHour = false): string {
  const date = createdOn(createdAt)
  if (date === null) return 'Cofre sem data'
  return `Cofre de ${day.format(date)}${withHour ? `, ${hour.format(date)}` : ''}`
}

/** The label of each vault, by id, all different (see the top of this file). */
export function vaultLabels(vaults: readonly Labelled[]): Map<string, string> {
  const first = vaults.map(
    (vault) => vault.name ?? vault.folderName ?? derivedVaultName(vault.createdAt),
  )
  const count = (labels: readonly string[], label: string) =>
    labels.filter((other) => other === label).length
  // A derived name shared with another label gets its hour.
  const second = vaults.map((vault, index) => {
    const label = first[index] ?? ''
    return vault.name === null && vault.folderName === undefined && count(first, label) > 1
      ? derivedVaultName(vault.createdAt, true)
      : label
  })
  // Whatever is still the same is numbered in list order, the first one left as it is.
  const seen = new Map<string, number>()
  const labels = new Map<string, string>()
  vaults.forEach((vault, index) => {
    const label = second[index] ?? ''
    const times = (seen.get(label) ?? 0) + 1
    seen.set(label, times)
    labels.set(vault.id, times === 1 ? label : `${label} (${String(times)})`)
  })
  return labels
}

const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })

/** Characters as a person counts them (an accented letter or an emoji is one). */
function characters(text: string): number {
  return Array.from(graphemes.segment(text)).length
}

/** What is wrong with a name typed for a vault; null when it can be kept (empty included). */
export function vaultNameProblem(name: string): string | null {
  const trimmed = name.trim()
  if (characters(trimmed) > VAULT_NAME_MAX) {
    return `Use até ${String(VAULT_NAME_MAX)} caracteres.`
  }
  // eslint-disable-next-line no-control-regex -- control characters are what is refused
  if (/[\u0000-\u001f\u007f]/u.test(trimmed)) return 'O nome não pode ter quebras de linha.'
  return null
}
