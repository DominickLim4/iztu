import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS, VaultPath } from '@/platform/types'
import {
  PluginCallError,
  type Broker,
  type BrokerContext,
  type PluginManifest,
  type PluginPermissions,
} from '@/plugins'
import { readEvents } from '@/vault'
import { listTrash } from '@/vault/trash'
import { revisionOf } from './broker'
import { createWriteBroker, type WriteAsk } from './write'
import { WRITE_CAP } from './write-budget'

// What a plugin may write (plan decision 12): notes inside its notesWrite folders, never
// .studydom, never content mounted from a class, only .md, only over the version it read, with the
// previous version kept in the trash and the note's id untouched; past 20 notes in a run, only if
// the person allows. Its own events in the log, and its own settings file.

const DEVICE = 'web-abcdefghjkmn'
const NOTE = 'Diário/hoje.md'
const NOTE_TEXT = '---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\n---\nHoje.\n'

function manifest(id: string, permissions: PluginPermissions): PluginManifest {
  return { id, name: 'Resumo do dia', version: '1.0.0', apiVersion: 1, permissions }
}

const WRITER: PluginPermissions = {
  notesRead: [''],
  notesWrite: ['Diário'],
  log: true,
  settings: true,
}

function context(
  options: {
    id?: string
    permissions?: PluginPermissions
    run?: number | null
    signal?: AbortSignal
  } = {},
): BrokerContext {
  const id = options.id ?? 'resumo'
  return {
    pluginId: id,
    manifest: manifest(id, options.permissions ?? WRITER),
    signal: options.signal ?? new AbortController().signal,
    run: options.run === undefined ? 1 : options.run,
    asking: (work) => work,
  }
}

interface Setup {
  fs: VaultFS
  broker: Broker
  /** Every write and read the broker made of the vault. */
  touched: string[]
  flushed: VaultPath[]
  asked: Parameters<WriteAsk>[0][]
  answers: boolean[]
}

async function setup(files: Record<string, string> = { [NOTE]: NOTE_TEXT }): Promise<Setup> {
  const base = createMemoryVaultFS()
  for (const [path, text] of Object.entries(files)) await base.write(path, text)
  const touched: string[] = []
  const flushed: VaultPath[] = []
  const asked: Parameters<WriteAsk>[0][] = []
  const answers: boolean[] = []
  const fs: VaultFS = {
    list: (dir, options) => base.list(dir, options),
    stat: (path) => base.stat(path),
    readBytes: (path) => base.readBytes(path),
    rename: (from, to) => base.rename(from, to),
    remove: (path) => base.remove(path),
    watch: (onChange) => base.watch(onChange),
    readText: (path) => {
      touched.push(`read ${path}`)
      return base.readText(path)
    },
    write: (path, data, options) => {
      touched.push(`write ${path}`)
      return base.write(path, data, options)
    },
  }
  const broker = createWriteBroker({
    fs,
    mountAt: (path) =>
      Promise.resolve(path.startsWith('courses/turma/') ? { folder: 'turma' } : null),
    flushPending: (path) => {
      flushed.push(path)
      return Promise.resolve(true)
    },
    device: () => Promise.resolve(DEVICE),
    ask: (question) => {
      asked.push(question)
      return Promise.resolve(answers.shift() ?? false)
    },
  })
  return { fs, broker, touched, flushed, asked, answers }
}

async function refused(call: () => unknown): Promise<string> {
  try {
    await call()
  } catch (error) {
    if (error instanceof PluginCallError) return error.code
    throw error
  }
  throw new Error('the call was answered')
}

async function text(fs: VaultFS, path: string): Promise<string | null> {
  return fs.readText(path).then(
    (read) => read.text,
    () => null,
  )
}

describe('notes.write', () => {
  it('creates a note inside its folders, without a revision, and gives its revision', async () => {
    const { fs, broker } = await setup()

    const written = await broker['notes.write']?.(
      { path: 'Diário/2026-12-16.md', text: '# Dia\n' },
      context(),
    )

    expect(written).toEqual({ revision: await revisionOf('# Dia\n') })
    expect(await text(fs, 'Diário/2026-12-16.md')).toBe('# Dia\n')
    expect(await listTrash(fs)).toEqual([])
  })

  it.each([
    ['outside its folders', 'Estudos/x.md', 'not-allowed'],
    ['in a folder it may only read', 'Leituras/x.md', 'not-allowed'],
    ["in the app's folder", '.studydom/plugins/resumo/data.md', 'not-allowed'],
    ["in the app's folder in another case", '.StudyDom/x.md', 'not-allowed'],
    ['a file that is not a note', 'Diário/x.txt', 'invalid'],
    ['climbing out of its folders', 'Diário/../Estudos/x.md', 'invalid'],
    ['an absolute path', '/Diário/x.md', 'invalid'],
  ])('refuses a note %s before touching the vault', async (_, path, code) => {
    const { broker, touched } = await setup()

    expect(await refused(() => broker['notes.write']?.({ path, text: 'x' }, context()))).toBe(code)
    expect(touched).toEqual([])
  })

  it('refuses .studydom even to a plugin that may write the whole vault', async () => {
    const { broker, touched } = await setup()
    const all = context({ permissions: { notesWrite: [''] } })

    for (const path of ['.studydom/vault.json', '.studydom/trash/x.md', '.studydom/x.md']) {
      expect(await refused(() => broker['notes.write']?.({ path, text: '{}' }, all))).toBe(
        'not-allowed',
      )
    }
    expect(touched).toEqual([])
  })

  it('refuses content mounted from a class, with a clear reason, writing nothing', async () => {
    const { fs, broker } = await setup()
    const all = context({ permissions: { notesWrite: [''] } })

    const call = broker['notes.write']?.({ path: 'courses/turma/aula.md', text: 'x' }, all)
    await expect(call).rejects.toThrow(/turma/u)
    await expect(call).rejects.toMatchObject({ code: 'not-allowed' })
    expect(await text(fs, 'courses/turma/aula.md')).toBeNull()
    // The vault's own course folders are its own.
    await broker['notes.write']?.({ path: 'courses/meu/aula.md', text: 'x' }, all)
    expect(await text(fs, 'courses/meu/aula.md')).toBe('x')
  })

  it('only creates without a revision: an existing note is a conflict, left as it is', async () => {
    const { fs, broker } = await setup()

    expect(await refused(() => broker['notes.write']?.({ path: NOTE, text: 'x' }, context()))).toBe(
      'conflict',
    )
    expect(await text(fs, NOTE)).toBe(NOTE_TEXT)
    expect(await listTrash(fs)).toEqual([])
  })

  it('refuses a revision the note no longer has: nothing written, nothing in the trash', async () => {
    const { fs, broker } = await setup()
    const old = await revisionOf('---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\n---\nOntem.\n')

    expect(
      await refused(() =>
        broker['notes.write']?.({ path: NOTE, text: NOTE_TEXT + 'x', revision: old }, context()),
      ),
    ).toBe('conflict')
    expect(await text(fs, NOTE)).toBe(NOTE_TEXT)
    expect(await listTrash(fs)).toEqual([])
  })

  it('says not-found for a revision of a note that is not there', async () => {
    const { broker } = await setup()

    expect(
      await refused(() =>
        broker['notes.write']?.(
          { path: 'Diário/nada.md', text: 'x', revision: 'a'.repeat(32) },
          context(),
        ),
      ),
    ).toBe('not-found')
  })

  it('changes a note over the revision read, keeping the previous version in the trash', async () => {
    const { fs, broker, flushed } = await setup()
    const next = `${NOTE_TEXT}Mais uma linha.\n`

    const written = await broker['notes.write']?.(
      { path: NOTE, text: next, revision: await revisionOf(NOTE_TEXT) },
      context(),
    )

    expect(written).toEqual({ revision: await revisionOf(next) })
    expect(await text(fs, NOTE)).toBe(next)
    // What the editor held unsaved was saved first, so the revision is checked against it.
    expect(flushed).toEqual([NOTE])
    const trash = await listTrash(fs)
    expect(trash).toHaveLength(1)
    expect(trash[0]?.originalPath).toBe(NOTE)
    expect(await text(fs, `.studydom/trash/${trash[0]?.id ?? ''}/files/${NOTE}`)).toBe(NOTE_TEXT)
  })

  it('writes nothing, and keeps nothing, when the text is the same', async () => {
    const { fs, broker, touched } = await setup()
    const revision = await revisionOf(NOTE_TEXT)

    expect(
      await broker['notes.write']?.({ path: NOTE, text: NOTE_TEXT, revision }, context()),
    ).toEqual({ revision })
    expect(touched.filter((entry) => entry.startsWith('write'))).toEqual([])
    expect(await listTrash(fs)).toEqual([])
  })

  it.each([
    ['changes the id', '---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K7\n---\nHoje.\n'],
    ['takes the id out', 'Hoje.\n'],
    ['hides it in a frontmatter that does not read', '---\nid: [\n---\nHoje.\n'],
    ['writes it twice', '---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\nid: outro\n---\nHoje.\n'],
  ])('refuses a change that %s', async (_, next) => {
    const { fs, broker } = await setup()

    const revision = await revisionOf(NOTE_TEXT)
    expect(
      await refused(() => broker['notes.write']?.({ path: NOTE, text: next, revision }, context())),
    ).toBe('not-allowed')
    expect(await text(fs, NOTE)).toBe(NOTE_TEXT)
    expect(await listTrash(fs)).toEqual([])
  })

  it.each([
    ['with an id', '---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\n---\nNova.\n'],
    ['with an id written as a flow mapping', '---\n{id: x}\n---\nNova.\n'],
  ])('refuses to create a note %s', async (_, next) => {
    const { fs, broker } = await setup()

    expect(
      await refused(() =>
        broker['notes.write']?.({ path: 'Diário/nova.md', text: next }, context()),
      ),
    ).toBe('not-allowed')
    expect(await text(fs, 'Diário/nova.md')).toBeNull()
  })

  it('adds an id to no note that had none', async () => {
    const { fs, broker } = await setup({ 'Diário/sem-id.md': 'Texto.\n' })

    const revision = await revisionOf('Texto.\n')
    expect(
      await refused(() =>
        broker['notes.write']?.(
          {
            path: 'Diário/sem-id.md',
            text: '---\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\n---\nTexto.\n',
            revision,
          },
          context(),
        ),
      ),
    ).toBe('not-allowed')
    expect(await text(fs, 'Diário/sem-id.md')).toBe('Texto.\n')
  })

  it('keeps the frontmatter free otherwise: tags and title change, the id stays', async () => {
    const { fs, broker } = await setup()
    const next = '---\nid: "01JE5Z1AXRQ2N4V6B8D0F2H4K6"\ntags: [resumo]\n---\nHoje.\n'

    await broker['notes.write']?.(
      { path: NOTE, text: next, revision: await revisionOf(NOTE_TEXT) },
      context(),
    )
    expect(await text(fs, NOTE)).toBe(next)
  })

  it('asks the person past 20 notes in a run, and "Não" writes nothing more', async () => {
    const { fs, broker, asked } = await setup()
    for (let i = 0; i < WRITE_CAP; i++) {
      await broker['notes.write']?.({ path: `Diário/${String(i)}.md`, text: 'x' }, context())
    }

    expect(
      await refused(() =>
        broker['notes.write']?.({ path: 'Diário/mais.md', text: 'x' }, context()),
      ),
    ).toBe('not-allowed')
    expect(asked).toEqual([
      {
        plugin: 'Resumo do dia',
        written: WRITE_CAP,
        next: 'Diário/mais.md',
        command: true,
        more: WRITE_CAP,
      },
    ])
    expect(await text(fs, 'Diário/mais.md')).toBeNull()
    // The rest of the run is refused without asking again.
    expect(
      await refused(() =>
        broker['notes.write']?.({ path: 'Diário/outra.md', text: 'x' }, context()),
      ),
    ).toBe('not-allowed')
    expect(asked).toHaveLength(1)
  })

  it('"Sim" lets the run go on', async () => {
    const { fs, broker, answers } = await setup()
    answers.push(true)
    for (let i = 0; i <= WRITE_CAP; i++) {
      await broker['notes.write']?.({ path: `Diário/${String(i)}.md`, text: 'x' }, context())
    }
    expect(await text(fs, `Diário/${String(WRITE_CAP)}.md`)).toBe('x')
  })

  it('counts each plugin on its own', async () => {
    const { broker, asked } = await setup()
    for (const id of ['resumo', 'outro']) {
      for (let i = 0; i < WRITE_CAP; i++) {
        await broker['notes.write']?.(
          { path: `Diário/${id}-${String(i)}.md`, text: 'x' },
          context({ id }),
        )
      }
    }
    expect(asked).toEqual([])
  })
})

describe('log.append', () => {
  it('writes an ext event of the plugin’s own kind in this device’s log', async () => {
    const { fs, broker } = await setup()

    await broker['log.append']?.({ kind: 'dia-fechado', data: { notas: 3 } }, context())
    await broker['log.append']?.({ kind: 'sem-dados' }, context())

    const log = await readEvents(fs)
    expect(log.skipped).toEqual([])
    expect(log.events).toEqual([
      expect.objectContaining({
        type: 'ext',
        device: DEVICE,
        kind: 'plugin.resumo.dia-fechado',
        data: { notas: 3 },
      }),
      expect.objectContaining({ kind: 'plugin.resumo.sem-dados', data: null }),
    ])
  })
})

describe('settings', () => {
  const FILE = '.studydom/plugins/resumo/data.json'

  it('keeps its value in its own data.json, which no other plugin sees', async () => {
    const { fs, broker } = await setup()

    expect(await broker['settings.get']?.({}, context())).toBeNull()
    await broker['settings.set']?.({ value: { ultima: '2026-12-16' } }, context())
    expect(await broker['settings.get']?.({}, context())).toEqual({ ultima: '2026-12-16' })
    expect(JSON.parse((await text(fs, FILE)) ?? '')).toEqual({ ultima: '2026-12-16' })
    expect(await broker['settings.get']?.({}, context({ id: 'outro' }))).toBeNull()
  })

  it('refuses to write over a value changed elsewhere since it read it', async () => {
    const { fs, broker } = await setup()
    await broker['settings.set']?.({ value: 1 }, context())
    expect(await broker['settings.get']?.({}, context())).toBe(1)
    await fs.write(FILE, '2')

    expect(await refused(() => broker['settings.set']?.({ value: 3 }, context()))).toBe('conflict')
    expect(await text(fs, FILE)).toBe('2')
    expect(await broker['settings.get']?.({}, context())).toBe(2)
    await broker['settings.set']?.({ value: 3 }, context())
    expect(await text(fs, FILE)).toBe('3')
  })

  it('says invalid for a data.json that does not read as JSON', async () => {
    const { fs, broker } = await setup()
    await fs.write(FILE, '{')

    expect(await refused(() => broker['settings.get']?.({}, context()))).toBe('invalid')
  })
})
