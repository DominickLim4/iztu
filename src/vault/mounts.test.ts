import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryMountStore, createMemoryVaultFS } from '@/platform/memory/memory'
import { expectVaultFsError, vaultFsContract } from '@/platform/testing/vaultfs-contract'
import type { VaultFS, VaultPath } from '@/platform/types'
import {
  composeMounts,
  type MountInput,
  type MountManifest,
  type MountSource,
  type MountedVaultFS,
} from './mounts'

const encoder = new TextEncoder()

function files(entries: Record<string, string>): Map<string, Uint8Array> {
  return new Map(Object.entries(entries).map(([path, text]) => [path, encoder.encode(text)]))
}

function mount(
  id: string,
  folder: string,
  entries: Record<string, string>,
  publication = 1,
): MountInput {
  return {
    id,
    origin: { organization: 'org-sintetica', turma: 'turma-manha' },
    publication,
    folder,
    files: files(entries),
  }
}

const COURSE = {
  'courses/course.md': '---\ntype: course\ntitle: Grafos\n---\n- [[01-intro]]\n',
  'courses/01-intro.md': '---\ntype: lesson\n---\n# Introdução\n',
  'courses/assets/figura.png': 'png',
  'questions/grafos/bfs.md': '# BFS\n',
}

/**
 * A source that hands the composition whatever it is given, as a store with a defect (or a newer
 * format) could: the composition must hold its own line, not trust the store's checks.
 */
function rawSource(
  mounts: { id: string; folder: string; storedAt?: number; files: Record<string, string> }[],
): MountSource {
  const manifests: MountManifest[] = mounts.map((item) => ({
    id: item.id,
    origin: { organization: 'org', turma: 'turma' },
    publication: 1,
    folder: item.folder,
    storedAt: item.storedAt ?? 1000,
    files: Object.entries(item.files).map(([path, text]) => ({
      path,
      size: encoder.encode(text).length,
    })),
  }))
  return {
    list: () => Promise.resolve(manifests),
    readFile: (id, path) => {
      const found = mounts.find((item) => item.id === id)?.files[path]
      return Promise.resolve(
        found === undefined ? null : { bytes: encoder.encode(found), storedAt: 1000 },
      )
    },
    watch: () => () => undefined,
  }
}

async function tree(fs: VaultFS): Promise<{ path: VaultPath; kind: string; text?: string }[]> {
  const entries = await fs.list('', { recursive: true })
  return Promise.all(
    entries.map(async (entry) =>
      entry.kind === 'dir'
        ? { path: entry.path, kind: entry.kind }
        : { path: entry.path, kind: entry.kind, text: (await fs.readText(entry.path)).text },
    ),
  )
}

async function paths(fs: VaultFS): Promise<VaultPath[]> {
  return (await fs.list('', { recursive: true })).map((entry) => entry.path)
}

// What is not mounted behaves exactly as the vault itself does.
vaultFsContract('composed, with no mounts', () =>
  Promise.resolve(composeMounts(createMemoryVaultFS(), createMemoryMountStore())),
)

describe('composeMounts', () => {
  let vault: VaultFS
  let store: ReturnType<typeof createMemoryMountStore>
  let fs: MountedVaultFS

  beforeEach(() => {
    vault = createMemoryVaultFS()
    store = createMemoryMountStore()
    fs = composeMounts(vault, store)
  })

  describe('reading', () => {
    it('shows a mount under courses/<folder> and questions/<folder>, beside the vault', async () => {
      await vault.write('notes/a.md', 'nota')
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect(await paths(fs)).toEqual([
        'courses',
        'courses/turma-grafos',
        'courses/turma-grafos/01-intro.md',
        'courses/turma-grafos/assets',
        'courses/turma-grafos/assets/figura.png',
        'courses/turma-grafos/course.md',
        'notes',
        'notes/a.md',
        'questions',
        'questions/turma-grafos',
        'questions/turma-grafos/grafos',
        'questions/turma-grafos/grafos/bfs.md',
      ])
      expect((await fs.list('')).map((entry) => [entry.path, entry.kind])).toEqual([
        ['courses', 'dir'],
        ['notes', 'dir'],
        ['questions', 'dir'],
      ])
      expect((await fs.list('courses/turma-grafos')).map((entry) => entry.path)).toEqual([
        'courses/turma-grafos/01-intro.md',
        'courses/turma-grafos/assets',
        'courses/turma-grafos/course.md',
      ])
      expect((await fs.readText('questions/turma-grafos/grafos/bfs.md')).text).toBe('# BFS\n')
      const bytes = await fs.readBytes('courses/turma-grafos/assets/figura.png')
      expect(new TextDecoder().decode(bytes.bytes)).toBe('png')
      // Nothing was written into the vault.
      expect(await paths(vault)).toEqual(['notes', 'notes/a.md'])
    })

    it('mixes a real area folder with the mounted ones', async () => {
      await vault.write('courses/meu-curso/course.md', 'meu')
      await vault.write('questions/historia/roma.md', '# Roma\n')
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect((await fs.list('courses')).map((entry) => entry.path)).toEqual([
        'courses/meu-curso',
        'courses/turma-grafos',
      ])
      expect((await fs.list('questions')).map((entry) => entry.path)).toEqual([
        'questions/historia',
        'questions/turma-grafos',
      ])
      expect((await fs.readText('courses/meu-curso/course.md')).text).toBe('meu')
      expect(await fs.stat('courses/turma-grafos/course.md')).not.toBeNull()
    })

    it('keeps the stat of a mounted file the same from read to read, and in list and stat', async () => {
      await store.put(mount('m1', 'turma-grafos', COURSE))
      const path = 'courses/turma-grafos/course.md'

      const first = await fs.readText(path)
      const second = await fs.readText(path)
      const listed = (await fs.list('courses/turma-grafos')).find((entry) => entry.path === path)

      expect(first.stat).toEqual(second.stat)
      expect(await fs.stat(path)).toEqual(first.stat)
      expect(listed).toMatchObject(first.stat)
      expect(first.stat.size).toBe(encoder.encode(COURSE['courses/course.md']).length)
    })

    it('gives a replaced mount a new stat', async () => {
      await store.put(mount('m1', 'turma-grafos', COURSE))
      const before = await fs.stat('courses/turma-grafos/course.md')
      await store.put(
        mount('m1', 'turma-grafos', { ...COURSE, 'courses/course.md': 'nova versão' }, 2),
      )

      const after = await fs.readText('courses/turma-grafos/course.md')
      expect(after.text).toBe('nova versão')
      expect(after.stat).not.toEqual(before)
    })

    it('answers like the vault for what a mount does not hold', async () => {
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect(await fs.stat('courses/turma-grafos/missing.md')).toBeNull()
      await expectVaultFsError(fs.readText('courses/turma-grafos/missing.md'), 'not-found')
      await expectVaultFsError(fs.readText('courses/turma-grafos/assets'), 'not-found')
      await expectVaultFsError(fs.list('courses/turma-grafos/course.md'), 'not-found')
      await expectVaultFsError(fs.list('courses/outra'), 'not-found')
      await expectVaultFsError(fs.readText('courses/turma-grafos/../x.md'), 'invalid-path')
    })

    it('tells where a mounted path comes from, and nothing for a vault path', async () => {
      await vault.write('courses/meu/course.md', 'meu')
      await store.put(mount('m1', 'turma-grafos', COURSE, 12))

      expect(await fs.mountAt('courses/turma-grafos/01-intro.md')).toEqual({
        id: 'm1',
        origin: { organization: 'org-sintetica', turma: 'turma-manha' },
        publication: 12,
        folder: 'turma-grafos',
      })
      expect(await fs.mountAt('questions/turma-grafos')).toMatchObject({ id: 'm1' })
      expect(await fs.mountAt('courses/meu/course.md')).toBeNull()
      expect(await fs.mountAt('courses')).toBeNull()
    })

    it('lists the folders the mounts show, with a fingerprint that moves with every version', async () => {
      expect(await fs.shown()).toEqual({ roots: new Map(), fingerprint: '' })
      await vault.write('courses/Tomada/course.md', 'da pessoa')
      await store.put(mount('m1', 'turma-grafos', COURSE, 3))
      await store.put(mount('m2', 'tomada', { 'courses/course.md': 'x' }))

      const first = await fs.shown()
      // The folder the vault holds wins: m2 shows nothing, so it has no root.
      expect([...first.roots.keys()]).toEqual(['courses/turma-grafos', 'questions/turma-grafos'])
      expect(first.roots.get('courses/turma-grafos')).toMatchObject({
        id: 'm1',
        folder: 'turma-grafos',
        publication: 3,
      })
      expect(first.fingerprint).not.toBe('')

      await store.put(mount('m1', 'turma-grafos', COURSE, 3))
      const replaced = await fs.shown()
      expect([...replaced.roots.keys()]).toEqual([...first.roots.keys()])
      expect(replaced.fingerprint).not.toBe(first.fingerprint)
      await store.remove('m2')
      expect((await fs.shown()).fingerprint).not.toBe(replaced.fingerprint)
    })
  })

  describe('a real folder of the same name', () => {
    it('wins over the mount, and the collision is reported', async () => {
      await vault.write('courses/turma-grafos/course.md', 'a pessoa escreveu este')
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect((await fs.readText('courses/turma-grafos/course.md')).text).toBe(
        'a pessoa escreveu este',
      )
      expect(await fs.stat('courses/turma-grafos/01-intro.md')).toBeNull()
      expect(await fs.mountAt('courses/turma-grafos/course.md')).toBeNull()
      // The other area of the same mount still shows.
      expect((await fs.readText('questions/turma-grafos/grafos/bfs.md')).text).toBe('# BFS\n')
      expect(await fs.conflicts()).toEqual([
        { kind: 'vault', mount: 'm1', path: 'courses/turma-grafos' },
      ])
      // The real folder is the vault's to write, as before.
      await fs.write('courses/turma-grafos/02.md', 'minha')
      expect((await vault.readText('courses/turma-grafos/02.md')).text).toBe('minha')
    })

    it('wins also when it differs only by case or Unicode form', async () => {
      await vault.write('courses/Turma-Árvore/course.md', 'real')
      await store.put(mount('m1', 'turma-árvore'.normalize('NFD'), COURSE))

      expect((await fs.list('courses')).map((entry) => entry.path)).toEqual([
        'courses/Turma-Árvore',
      ])
      expect(await fs.conflicts()).toEqual([
        { kind: 'vault', mount: 'm1', path: 'courses/turma-árvore' },
      ])
    })

    it('a mount that takes a folder another mount shows is reported, not merged', async () => {
      const source = rawSource([
        { id: 'a', folder: 'turma', files: { 'courses/course.md': 'de a' } },
        { id: 'b', folder: 'TURMA', files: { 'courses/course.md': 'de b' } },
      ])
      const composed = composeMounts(vault, source)

      expect(await tree(composed)).toEqual([
        { path: 'courses', kind: 'dir' },
        { path: 'courses/turma', kind: 'dir' },
        { path: 'courses/turma/course.md', kind: 'file', text: 'de a' },
      ])
      expect(await composed.conflicts()).toEqual([
        { kind: 'mount', mount: 'b', path: 'courses/TURMA', other: 'a' },
      ])
    })

    it('a file where an area folder would be hides the area’s mounts, reported', async () => {
      await vault.write('questions', 'um arquivo chamado questions')
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect((await fs.readText('questions')).text).toBe('um arquivo chamado questions')
      expect(await fs.stat('courses/turma-grafos/course.md')).not.toBeNull()
      expect(await fs.conflicts()).toEqual([
        { kind: 'vault', mount: 'm1', path: 'questions/turma-grafos' },
      ])
    })

    it('shows the mount inside the vault’s own area folder, whatever its case', async () => {
      await vault.write('Courses/meu/course.md', 'meu')
      await store.put(mount('m1', 'turma-grafos', COURSE))

      expect((await fs.list('')).map((entry) => entry.path)).toEqual(['Courses', 'questions'])
      expect((await fs.readText('Courses/turma-grafos/course.md')).text).toContain('Grafos')
    })
  })

  describe('hostile paths in a mount', () => {
    const hostile = {
      '../fora.md': 'x',
      '/absoluto.md': 'x',
      '.studydom/vault.json': '{}',
      'courses/../../fora.md': 'x',
      'courses/.studydom/log/x.jsonl': 'x',
      'notes/fora-da-area.md': 'x',
      courses: 'a área como arquivo',
      'courses/CON.md': 'x',
      'courses/barra\\invertida.md': 'x',
      'courses/.DS_Store': 'x',
      'courses/ok.md': 'fica',
      'courses/dup.md': 'um',
      'courses/Dup.md': 'gêmeo por maiúscula',
      'courses/açaí.md': 'NFC',
      ['courses/açaí.md'.normalize('NFD')]: 'gêmeo por forma Unicode',
      'courses/pasta': 'arquivo onde há pasta',
      'courses/pasta/dentro.md': 'x',
    }

    it('never shows anything outside the mount’s folder, and reports what it left out', async () => {
      await vault.write('.studydom/vault.json', '{"real":true}')
      await vault.write('notes/a.md', 'a')
      const composed = composeMounts(
        vault,
        rawSource([{ id: 'm', folder: 'turma', files: hostile }]),
      )

      const extra = (await paths(composed)).filter(
        (path) => !['.studydom', '.studydom/vault.json', 'notes', 'notes/a.md'].includes(path),
      )
      for (const path of extra) {
        expect(
          ['courses', 'courses/turma'].includes(path) || path.startsWith('courses/turma/'),
        ).toBe(true)
      }
      expect(extra).toEqual(['courses', 'courses/turma', 'courses/turma/ok.md'])
      expect((await composed.readText('.studydom/vault.json')).text).toBe('{"real":true}')
      const refused = (await composed.conflicts()).flatMap((conflict) =>
        conflict.kind === 'refused' ? [conflict.file] : [],
      )
      expect(refused.sort()).toEqual(
        Object.keys(hostile)
          .filter((path) => path !== 'courses/ok.md')
          .sort(),
      )
    })

    it.each(['..', '.', '.studydom', 'a/b', '', 'CON', '.DS_Store', 'nome.'])(
      'shows nothing of a mount whose folder is %j',
      async (folder) => {
        const composed = composeMounts(
          vault,
          rawSource([{ id: 'm', folder, files: { 'courses/course.md': 'x' } }]),
        )

        expect(await paths(composed)).toEqual([])
        expect(await composed.conflicts()).toEqual([{ kind: 'refused', mount: 'm', file: null }])
      },
    )
  })

  describe('writing', () => {
    async function snapshotStore() {
      const manifests = await store.list()
      return Promise.all(manifests.map(async (manifest) => store.read(manifest.id)))
    }

    beforeEach(async () => {
      await vault.write('notes/a.md', 'a')
      await vault.write('courses/meu/course.md', 'meu')
      await store.put(mount('m1', 'turma-grafos', COURSE))
    })

    it('refuses every change under a mounted path, and changes nothing', async () => {
      const before = { vault: await tree(vault), store: await snapshotStore() }
      const seen: VaultPath[][] = []
      const stop = fs.watch((changed) => seen.push(changed))
      const inside = 'courses/turma-grafos/course.md'

      await expectVaultFsError(fs.write(inside, 'x'), 'read-only')
      await expectVaultFsError(fs.write(inside, 'x', { ifUnchanged: null }), 'read-only')
      await expectVaultFsError(fs.write('courses/turma-grafos/nova/pasta.md', 'x'), 'read-only')
      await expectVaultFsError(fs.write('courses/turma-grafos', 'x'), 'read-only')
      await expectVaultFsError(fs.write('COURSES/Turma-Grafos/novo.md', 'x'), 'read-only')
      await expectVaultFsError(fs.write('questions/turma-grafos/grafos/bfs.md', 'x'), 'read-only')
      await expectVaultFsError(fs.rename(inside, 'notes/levada.md'), 'read-only')
      await expectVaultFsError(fs.rename('notes/a.md', 'courses/turma-grafos/a.md'), 'read-only')
      await expectVaultFsError(fs.rename('notes', 'courses/turma-grafos/notes'), 'read-only')
      await expectVaultFsError(fs.rename('notes', 'courses/turma-grafos'), 'read-only')
      await expectVaultFsError(fs.rename('courses/turma-grafos', 'courses/outra'), 'read-only')
      await expectVaultFsError(fs.rename(inside, 'courses/turma-grafos/outro.md'), 'read-only')
      await expectVaultFsError(fs.remove(inside), 'read-only')
      await expectVaultFsError(fs.remove('courses/turma-grafos'), 'read-only')
      await expectVaultFsError(fs.remove('questions/turma-grafos/grafos'), 'read-only')
      // The area folders hold mounted content: moving or removing them would not take it along.
      await expectVaultFsError(fs.remove('courses'), 'read-only')
      await expectVaultFsError(fs.remove('questions'), 'read-only')
      await expectVaultFsError(fs.rename('courses', 'cursos'), 'read-only')
      // An area folder that only the mounts make is a folder in the way.
      await expectVaultFsError(fs.write('questions', 'x'), 'exists')
      await expectVaultFsError(fs.rename('notes/a.md', 'questions'), 'exists')

      await new Promise((resolve) => setTimeout(resolve, 20))
      stop()
      expect(seen).toEqual([])
      expect({ vault: await tree(vault), store: await snapshotStore() }).toEqual(before)
    })

    it('passes every change outside the mounts to the vault', async () => {
      await fs.write('notes/b.md', 'b')
      await fs.write('courses/novo/course.md', 'novo')
      await fs.rename('notes/a.md', 'courses/meu/a.md')
      await fs.remove('courses/novo')
      await fs.write('questions/historia/roma.md', '# Roma\n')

      expect(await paths(vault)).toEqual([
        'courses',
        'courses/meu',
        'courses/meu/a.md',
        'courses/meu/course.md',
        'notes',
        'notes/b.md',
        'questions',
        'questions/historia',
        'questions/historia/roma.md',
      ])
    })

    it('behaves as the vault does for vault paths, with a mount beside them', async () => {
      const plain = createMemoryVaultFS()
      const steps: ((target: VaultFS) => Promise<unknown>)[] = [
        (target) => target.write('notes/x.md', 'x'),
        (target) => target.write('notes/x.md', 'y', { ifUnchanged: null }),
        (target) => target.rename('notes/x.md', 'notes/sub/x.md'),
        (target) => target.list('notes', { recursive: true }),
        (target) => target.stat('notes/sub'),
        (target) => target.readText('notes/sub/x.md'),
        (target) => target.write('notes/Sub/y.md', 'twin'),
        (target) => target.remove('notes/missing.md'),
        (target) => target.list('courses/meu'),
        (target) => target.write('courses/../x.md', 'x'),
        (target) => target.remove('notes'),
      ]
      await plain.write('courses/meu/course.md', 'meu')
      await plain.write('notes/a.md', 'a')
      const outcome = (result: PromiseSettledResult<unknown>) =>
        result.status === 'fulfilled'
          ? {
              ok: Array.isArray(result.value)
                ? result.value.map((e: { path: string }) => e.path)
                : typeof result.value,
            }
          : { error: (result.reason as { code?: string }).code }

      for (const step of steps) {
        const [onPlain, onComposed] = await Promise.allSettled([step(plain), step(fs)])
        expect(outcome(onComposed)).toEqual(outcome(onPlain))
      }
    })
  })

  describe('watch', () => {
    it('passes on the vault’s changes and the mounts’ changes, and stops when asked', async () => {
      const seen: VaultPath[][] = []
      const stop = fs.watch((changed) => seen.push(changed))

      await vault.write('notes/a.md', 'a')
      await expect.poll(() => seen).toEqual([['notes/a.md']])
      await store.put(mount('m1', 'turma-grafos', COURSE))
      await expect.poll(() => seen.length).toBe(2)
      expect(seen[1]).toEqual(['courses', 'questions'])
      await store.remove('m1')
      await expect.poll(() => seen.length).toBe(3)

      stop()
      await vault.write('notes/b.md', 'b')
      await store.put(mount('m2', 'outra', COURSE))
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(seen).toHaveLength(3)
    })
  })

  describe('a mount replaced while it is read', () => {
    it('gives each read one version whole, with that version’s stat', async () => {
      const v1 = mount('m1', 'turma', { 'courses/course.md': 'primeira', 'courses/a.md': 'A1' }, 1)
      const v2 = mount('m1', 'turma', { 'courses/course.md': 'segunda!', 'courses/a.md': 'A2' }, 2)
      await store.put(v1)

      for (let round = 0; round < 40; round += 1) {
        const next = round % 2 === 0 ? v2 : v1
        const [read] = await Promise.all([fs.readText('courses/turma/course.md'), store.put(next)])
        expect(['primeira', 'segunda!']).toContain(read.text)
        expect(read.stat.size).toBe(encoder.encode(read.text).length)
        const whole = await store.read('m1')
        expect([...(whole?.files.keys() ?? [])].sort()).toEqual([
          'courses/a.md',
          'courses/course.md',
        ])
        const texts = [...(whole?.files.values() ?? [])].map((bytes) =>
          new TextDecoder().decode(bytes),
        )
        expect([
          ['A1', 'primeira'],
          ['A2', 'segunda!'],
        ]).toContainEqual(texts.sort())
      }
    })
  })

  describe('while it is watched', () => {
    /** The store, counting how often the composition asks for the mounts. */
    function counted(source: MountSource): { source: MountSource; lists: () => number } {
      let lists = 0
      return {
        lists: () => lists,
        source: {
          list: () => {
            lists += 1
            return source.list()
          },
          readFile: (id, path) => source.readFile(id, path),
          watch: (onChange) => source.watch(onChange),
        },
      }
    }

    it('reads the layout once for many reads, and again after each change it reports', async () => {
      const lessons = Object.fromEntries(
        Array.from({ length: 50 }, (_, at) => [`courses/l${String(at)}.md`, `aula ${String(at)}`]),
      )
      await store.put(mount('m1', 'turma', { 'courses/course.md': 'curso', ...lessons }))
      const { source, lists } = counted(store)
      const view = composeMounts(vault, source)
      const heard: VaultPath[][] = []
      const stop = view.watch((changed) => heard.push(changed))

      for (const entry of await view.list('courses/turma', { recursive: true })) {
        await view.readText(entry.path)
      }
      expect(lists()).toBe(1)

      // The vault takes the mount's place: once the change is heard, the vault's own shows.
      await vault.write('courses/turma/course.md', 'meu')
      await expect.poll(() => heard.length).toBeGreaterThan(0)
      expect((await view.readText('courses/turma/course.md')).text).toBe('meu')
      expect(await view.stat('courses/turma/l1.md')).toBeNull()
      expect(lists()).toBe(2)

      // A mount stored is heard too.
      await vault.remove('courses/turma')
      await store.put(mount('m2', 'outra', { 'courses/course.md': 'outro' }))
      await expect.poll(async () => (await view.shown()).roots.has('courses/outra')).toBe(true)

      stop()
    })

    it('reads afresh at every call when nobody watches', async () => {
      await store.put(mount('m1', 'turma', COURSE))
      const { source, lists } = counted(store)
      const view = composeMounts(vault, source)
      await view.stat('courses/turma/course.md')
      await view.stat('courses/turma/01-intro.md')
      expect(lists()).toBe(2)

      // A change made straight to the vault shows at once.
      await vault.write('courses/turma/course.md', 'meu')
      expect((await view.readText('courses/turma/course.md')).text).toBe('meu')
    })

    it('drops the layout after a change made through it', async () => {
      await store.put(mount('m1', 'turma', COURSE))
      const view = composeMounts(vault, store)
      const stop = view.watch(() => undefined)
      expect((await view.shown()).roots.has('courses/turma')).toBe(true)
      // Unreported (no event reaches the watch yet), but made through the view: not kept.
      await view.write('courses/nova/course.md', 'nova')
      expect((await view.list('courses')).map((entry) => entry.path)).toContain('courses/nova')
      stop()
    })
  })
})
