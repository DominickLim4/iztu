import { PluginCallError, type Broker, type JsonValue } from '@/plugins'
import { isVaultFsError, type Stat, type VaultFS, type VaultPath } from '@/platform/types'
import type { Session } from '@/session'
import { mountedFs } from '@/session/mounted'
import { appendEvent, newExtEvent, splitFrontmatter } from '@/vault'
import { frontmatterFields, ownField } from '@/vault/indexer/frontmatter'
import { keepPreviousVersion } from '@/vault/trash'
import { revisionOf } from './broker'
import { settingsPath } from './packages'
import { writableNote } from './paths'
import { createWriteBudget, type WriteBudget, type WriteQuestion } from './write-budget'

// The app's answers to a plugin's writes (plan decision 12; docs/threat-model.md F4, "T: reescrever
// ou apagar o cofre"). The host has checked the call's shape, size and permission; here are the
// rules of a write, in this order, each before anything is written:
// - notes.write: a plain path to a note ('.md') inside the plugin's notesWrite folders, never
//   .studydom (./paths), never under content mounted from a class (shown inside the vault but kept
//   elsewhere: the write goes to the vault itself and would hide it); without a revision it only
//   creates, with one it changes only the version that revision names (the app never writes over
//   a file in silence); the note's `id` stays what it was (none for a new note); past the cap of a
//   run the person is asked (./write-budget); the previous version goes to the trash, and the
//   write is conditional on the file read.
// - log.append: an `ext` event 'plugin.<id>.<name>' in this device's log, append-only, by the
//   log's own writer.
// - settings: `.studydom/plugins/<id>/data.json`, the plugin's own (its id comes from the host,
//   never from the call), which consent does not cover (consent is bound to plugin.json and
//   main.js only).

/** The largest data.json the app reads: what settings.set may write. */
export const SETTINGS_MAX_BYTES = 64 * 1024

/** What the person is asked past the cap: the plugin, how many notes the run wrote, the next. */
export type WriteAsk = (
  question: WriteQuestion & { plugin: string },
  signal: AbortSignal,
) => Promise<boolean>

export interface WriteBrokerDeps {
  /** The open vault's own files (never the view with mounts). */
  fs: VaultFS
  /** The mount that shows `path` (content of a class, read-only), or null for the vault's own. */
  mountAt: (path: VaultPath) => Promise<object | null>
  /** Saves what an editor holds unsaved for `path`, so the revision is checked against it. */
  flushPending: (path: VaultPath) => Promise<boolean>
  /** This device's id in the log. */
  device: () => Promise<string>
  ask: WriteAsk
  now?: () => Date
}

/** The mount that shows `path` in the open vault of `session` (a class's content), or null. */
export async function mountAtIn(
  session: Pick<Session, 'mounts' | 'vaultFs'>,
  path: VaultPath,
): Promise<object | null> {
  const fs = mountedFs(session)
  return fs === null ? null : fs.mountAt(path)
}

function stillWanted(signal: AbortSignal): void {
  if (signal.aborted) throw new PluginCallError('timeout', 'O prazo da chamada passou.')
}

/**
 * What a note's text says its id is, as one comparable string: 'none', the id's value, or, when
 * the frontmatter does not read, that frontmatter's exact text (so a frontmatter that does not
 * read stays exactly as it was, and an id cannot hide in one that another reader might take).
 */
function identityOf(text: string | null): string {
  if (text === null) return 'none'
  const { frontmatterRaw } = splitFrontmatter(text)
  const fields = frontmatterFields(frontmatterRaw)
  if ('problem' in fields) return `unreadable:${frontmatterRaw ?? ''}`
  const id: unknown = ownField(fields.data, 'id')
  return id === undefined || id === null ? 'none' : `id:${JSON.stringify(id)}`
}

async function readCurrent(
  fs: VaultFS,
  path: VaultPath,
): Promise<{ text: string; stat: Stat } | null> {
  try {
    return await fs.readText(path)
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return null
    throw error
  }
}

/** A failure of the vault while writing, as the plugin sees it. */
function writeFailure(error: unknown, raw: string): PluginCallError {
  if (isVaultFsError(error, 'changed') || isVaultFsError(error, 'exists')) {
    return new PluginCallError(
      'conflict',
      `"${raw}" mudou enquanto era gravada: nada foi gravado. Leia de novo e refaça a mudança.`,
    )
  }
  if (isVaultFsError(error, 'read-only')) return mounted(raw)
  if (isVaultFsError(error, 'invalid-path')) {
    return new PluginCallError('invalid', `"${raw}" não é um nome que o cofre aceite.`)
  }
  if (isVaultFsError(error, 'quota')) {
    return new PluginCallError('failed', 'Não há espaço para gravar no cofre.')
  }
  return new PluginCallError('failed', `"${raw}" não pôde ser gravada.`)
}

function mounted(raw: string): PluginCallError {
  return new PluginCallError(
    'not-allowed',
    `"${raw}" fica no conteúdo de uma turma, que só pode ser lido: nenhum plugin grava ali.`,
  )
}

export function createWriteBroker(deps: WriteBrokerDeps): Broker {
  const { fs } = deps
  const now = deps.now ?? (() => new Date())
  const budgets = new Map<string, WriteBudget>()
  /** The data.json each plugin last read or wrote here: null when there was none. */
  const settingsSeen = new Map<string, Stat | null>()

  const budgetOf = (pluginId: string): WriteBudget => {
    let budget = budgets.get(pluginId)
    if (budget === undefined) {
      budget = createWriteBudget({ now: () => now().getTime() })
      budgets.set(pluginId, budget)
    }
    return budget
  }

  return {
    'notes.write': async ({ path: raw, text, revision }, context) => {
      const { manifest, signal, run, asking } = context
      const path = writableNote(raw, manifest.permissions.notesWrite ?? [])
      if ((await deps.mountAt(path)) !== null) throw mounted(raw)
      await deps.flushPending(path)
      const current = await readCurrent(fs, path)
      if (revision === undefined) {
        if (current !== null) {
          throw new PluginCallError(
            'conflict',
            `"${raw}" já existe: leia a nota e mande a revisão dela para alterá-la.`,
          )
        }
      } else {
        if (current === null) throw new PluginCallError('not-found', `A nota "${raw}" não existe.`)
        if ((await revisionOf(current.text)) !== revision) {
          throw new PluginCallError(
            'conflict',
            `"${raw}" mudou desde a leitura: nada foi gravado. Leia de novo e refaça a mudança.`,
          )
        }
      }
      if (identityOf(current?.text ?? null) !== identityOf(text)) {
        throw new PluginCallError(
          'not-allowed',
          current === null
            ? 'Um plugin não cria notas com "id" no frontmatter: o app dá o id às notas que cria.'
            : `Um plugin não muda o "id" do frontmatter de "${raw}" (nem o tira, nem o acrescenta).`,
        )
      }
      if (current !== null && current.text === text) return { revision: await revisionOf(text) }
      stillWanted(signal)
      const allowed = await budgetOf(context.pluginId).admit(path, run, {
        signal,
        // Only while the person is asked do the deadlines wait.
        ask: (question) => asking(deps.ask({ ...question, plugin: manifest.name }, signal)),
      })
      if (!allowed) {
        throw new PluginCallError(
          'not-allowed',
          'Você não permitiu que o plugin alterasse mais notas agora: nada foi gravado.',
        )
      }
      stillWanted(signal)
      if (current !== null) {
        try {
          await keepPreviousVersion(fs, path, current.text, now())
        } catch {
          throw new PluginCallError(
            'failed',
            `A versão atual de "${raw}" não pôde ir para a Lixeira, então nada foi gravado.`,
          )
        }
      }
      try {
        await fs.write(path, text, { ifUnchanged: current?.stat ?? null })
      } catch (error) {
        throw writeFailure(error, raw)
      }
      return { revision: await revisionOf(text) }
    },

    'log.append': async ({ kind, data }, { pluginId, signal }) => {
      const device = await deps.device()
      const event = newExtEvent(
        { kind: `plugin.${pluginId}.${kind}`, data: data ?? null },
        device,
        now(),
      )
      stillWanted(signal)
      const result = await appendEvent(fs, device, event, new Set([event.kind]))
      if (result.status === 'failed') {
        throw new PluginCallError('failed', 'O evento não pôde ser gravado no histórico.')
      }
      return null
    },

    'settings.get': async (_, { pluginId }) => {
      const path = settingsPath(pluginId)
      let read: { text: string; stat: Stat }
      try {
        const stat = await fs.stat(path)
        if (stat !== null && stat.size > SETTINGS_MAX_BYTES) {
          throw new PluginCallError('too-large', 'A configuração guardada passa de 64 KB.')
        }
        read = await fs.readText(path)
      } catch (error) {
        if (isVaultFsError(error, 'not-found')) {
          settingsSeen.set(pluginId, null)
          return null
        }
        throw error
      }
      let value: JsonValue
      try {
        value = JSON.parse(read.text) as JsonValue
      } catch {
        throw new PluginCallError(
          'invalid',
          'A configuração guardada (data.json) não é um JSON válido. Grave uma nova com settings.set.',
        )
      }
      settingsSeen.set(pluginId, read.stat)
      return value
    },

    'settings.set': async ({ value }, { pluginId, signal }) => {
      const path = settingsPath(pluginId)
      const seen = settingsSeen.get(pluginId)
      stillWanted(signal)
      try {
        // Over what this plugin last read or wrote here; never read: its first value here.
        const stat = await fs.write(
          path,
          JSON.stringify(value),
          seen === undefined ? undefined : { ifUnchanged: seen },
        )
        settingsSeen.set(pluginId, stat)
      } catch (error) {
        if (isVaultFsError(error, 'changed') || isVaultFsError(error, 'exists')) {
          settingsSeen.delete(pluginId)
          throw new PluginCallError(
            'conflict',
            'A configuração mudou fora do plugin (em outro aparelho?) desde a última leitura: leia com settings.get e grave de novo.',
          )
        }
        throw new PluginCallError('failed', 'A configuração não pôde ser gravada.')
      }
      return null
    },
  }
}
