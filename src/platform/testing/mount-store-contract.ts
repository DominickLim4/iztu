import { beforeEach, describe, expect, it } from 'vitest'
import type { MountStore } from '@/platform/mounts/mount-store'
import { MountError, type MountInput, type MountLimits, type MountProblem } from '@/vault/mounts'
import { rejectionOf } from './vaultfs-contract'

/** One device's mounts: `open()` gives another handle to the same storage, as another tab has. */
export interface MountStorage {
  open(): MountStore
}

/** Small on purpose, so the refusals are cheap to reach. */
export const CONTRACT_LIMITS: MountLimits = {
  maxFiles: 6,
  maxFileBytes: 64,
  maxTotalBytes: 160,
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function mountInput(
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
    files: new Map(Object.entries(entries).map(([path, text]) => [path, encoder.encode(text)])),
  }
}

async function problemOf(promise: Promise<unknown>): Promise<MountProblem> {
  const error = await rejectionOf(promise)
  expect(error, 'expected a MountError').toBeInstanceOf(MountError)
  return (error as MountError).problem
}

async function texts(store: MountStore, id: string): Promise<Record<string, string> | null> {
  const mount = await store.read(id)
  if (mount === null) return null
  return Object.fromEntries([...mount.files].map(([path, bytes]) => [path, decoder.decode(bytes)]))
}

/**
 * Behavior every MountStore adapter must share. `make` returns an empty storage, isolated from the
 * other tests', with the limits given.
 */
export function mountStoreContract(
  name: string,
  make: (limits: MountLimits) => Promise<MountStorage>,
): void {
  describe(`MountStore contract: ${name}`, { timeout: 30_000 }, () => {
    let storage: MountStorage
    let store: MountStore

    beforeEach(async () => {
      storage = await make(CONTRACT_LIMITS)
      store = storage.open()
    })

    describe('keeping mounts', () => {
      it('starts empty', async () => {
        expect(await store.list()).toEqual([])
        expect(await store.read('m1')).toBeNull()
        expect(await store.readFile('m1', 'courses/course.md')).toBeNull()
      })

      it('keeps a mount whole: its facts, its files sorted with their sizes, and their bytes', async () => {
        const manifest = await store.put(
          mountInput('m1', 'turma-grafos', {
            'questions/b.md': 'bb',
            'courses/course.md': 'curso',
            'courses/assets/x.png': 'png',
          }),
        )

        expect(manifest).toEqual({
          id: 'm1',
          origin: { organization: 'org-sintetica', turma: 'turma-manha' },
          publication: 1,
          folder: 'turma-grafos',
          storedAt: expect.any(Number) as number,
          files: [
            { path: 'courses/assets/x.png', size: 3 },
            { path: 'courses/course.md', size: 5 },
            { path: 'questions/b.md', size: 2 },
          ],
        })
        expect(await store.list()).toEqual([manifest])
        expect(await texts(store, 'm1')).toEqual({
          'courses/assets/x.png': 'png',
          'courses/course.md': 'curso',
          'questions/b.md': 'bb',
        })
        expect((await store.read('m1'))?.manifest).toEqual(manifest)
        const file = await store.readFile('m1', 'courses/course.md')
        expect(file && decoder.decode(file.bytes)).toBe('curso')
        expect(file?.storedAt).toBe(manifest.storedAt)
        expect(await store.readFile('m1', 'courses/missing.md')).toBeNull()
      })

      it('lists several mounts by id', async () => {
        await store.put(mountInput('b', 'turma-b', { 'courses/course.md': 'b' }))
        await store.put(mountInput('a', 'turma-a', { 'courses/course.md': 'a' }))

        expect((await store.list()).map((manifest) => manifest.id)).toEqual(['a', 'b'])
      })

      it('stores names in NFC, whatever form they came in', async () => {
        const manifest = await store.put(
          mountInput('m1', 'Árvore'.normalize('NFD'), {
            ['courses/ação.md'.normalize('NFD')]: 'x',
          }),
        )

        expect(manifest.folder).toBe('Árvore'.normalize('NFC'))
        expect(manifest.files.map((file) => file.path)).toEqual(['courses/ação.md'])
        expect(await store.readFile('m1', 'courses/ação.md')).not.toBeNull()
      })

      it('does not share byte buffers with the caller', async () => {
        const input = mountInput('m1', 'turma', { 'courses/course.md': 'abc' })
        await store.put(input)
        const given = input.files.get('courses/course.md')
        if (given) given[0] = 0x7a
        const first = await store.readFile('m1', 'courses/course.md')
        if (first) first.bytes[1] = 0x7a

        expect(await texts(store, 'm1')).toEqual({ 'courses/course.md': 'abc' })
      })

      it('replaces a mount with all its files at once, under a new storedAt', async () => {
        const first = await store.put(
          mountInput('m1', 'turma', { 'courses/course.md': 'v1', 'courses/old.md': 'old' }),
        )
        const second = await store.put(
          mountInput('m1', 'turma-nova', { 'courses/course.md': 'v2', 'courses/new.md': 'new' }, 2),
        )
        const third = await store.put(
          mountInput('m1', 'turma-nova', { 'courses/course.md': 'v2' }, 2),
        )

        expect(second.storedAt).toBeGreaterThan(first.storedAt)
        expect(third.storedAt).toBeGreaterThan(second.storedAt)
        expect(await store.list()).toEqual([third])
        expect(await texts(store, 'm1')).toEqual({ 'courses/course.md': 'v2' })
        expect(await store.readFile('m1', 'courses/old.md')).toBeNull()
      })

      it('removes a mount and all its files, and takes a missing one as removed', async () => {
        await store.put(mountInput('m1', 'turma', { 'courses/course.md': 'x' }))
        await store.put(mountInput('m2', 'outra', { 'courses/course.md': 'y' }))

        await store.remove('m1')
        await store.remove('m1')

        expect((await store.list()).map((manifest) => manifest.id)).toEqual(['m2'])
        expect(await store.read('m1')).toBeNull()
        expect(await store.readFile('m1', 'courses/course.md')).toBeNull()
        expect(await texts(store, 'm2')).toEqual({ 'courses/course.md': 'y' })
      })

      it('is seen through another handle to the same storage', async () => {
        await store.put(mountInput('m1', 'turma', { 'courses/course.md': 'x' }))

        expect(await texts(storage.open(), 'm1')).toEqual({ 'courses/course.md': 'x' })
      })
    })

    describe('refusals, which keep nothing and leave the mount there as it was', () => {
      const kept = { 'courses/course.md': 'v1' }

      async function expectUntouched(): Promise<void> {
        expect((await store.list()).map((manifest) => [manifest.id, manifest.publication])).toEqual(
          [['m1', 1]],
        )
        expect(await texts(store, 'm1')).toEqual(kept)
      }

      beforeEach(async () => {
        await store.put(mountInput('m1', 'turma', kept))
      })

      const hostile = [
        '../fora.md',
        '/absoluto.md',
        '.studydom/vault.json',
        'courses/../../fora.md',
        'courses/./x.md',
        'courses/.studydom/x.md',
        'notes/fora-da-area.md',
        'courses',
        'questions/',
        'courses//x.md',
        'courses/CON.md',
        'courses/a\\b.md',
        'courses/.DS_Store',
        'courses/nome.',
      ]

      it.each(hostile)('refuses a file at %j', async (path) => {
        const problem = await problemOf(
          store.put(mountInput('m1', 'turma', { 'courses/course.md': 'v2', [path]: 'x' }, 2)),
        )

        expect(problem).toMatchObject({ kind: 'unsafe-path', path })
        await expectUntouched()
      })

      it.each([
        ['case', 'courses/a.md', 'courses/A.md'],
        ['Unicode form', 'courses/ação.md', 'courses/ação.md'.normalize('NFD')],
        ['a file where a folder is', 'courses/pasta', 'courses/pasta/x.md'],
      ])('refuses two files that differ only by %s', async (_, one, other) => {
        const problem = await problemOf(
          store.put(mountInput('m1', 'turma', { [one]: '1', [other]: '2' }, 2)),
        )

        expect(problem).toMatchObject({ kind: 'unsafe-path' })
        await expectUntouched()
      })

      it.each(['', '.', '..', 'a/b', '.studydom', 'CON', '.DS_Store', 'nome.'])(
        'refuses the folder %j',
        async (folder) => {
          const problem = await problemOf(
            store.put(mountInput('m1', folder, { 'courses/course.md': 'v2' }, 2)),
          )

          expect(problem).toEqual({ kind: 'invalid', field: 'folder' })
          await expectUntouched()
        },
      )

      it('refuses a mount without an id, origin or publication it can keep', async () => {
        const good = mountInput('m2', 'outra', { 'courses/course.md': 'x' })
        const cases: [MountInput, string][] = [
          [{ ...good, id: '' }, 'id'],
          [{ ...good, id: 'a/b' }, 'id'],
          [{ ...good, id: 'x'.repeat(129) }, 'id'],
          [{ ...good, origin: { organization: '', turma: 't' } }, 'origin'],
          [{ ...good, origin: { organization: 'o', turma: 'x'.repeat(201) } }, 'origin'],
          [{ ...good, publication: -1 }, 'publication'],
          [{ ...good, publication: 1.5 }, 'publication'],
          [{ ...good, publication: Number.NaN }, 'publication'],
        ]

        for (const [input, field] of cases) {
          expect(await problemOf(store.put(input)), field).toEqual({ kind: 'invalid', field })
        }
        await expectUntouched()
      })

      it('refuses more files than the limit', async () => {
        const entries = Object.fromEntries(
          Array.from({ length: CONTRACT_LIMITS.maxFiles + 1 }, (_, i) => [
            `courses/${String(i)}.md`,
            'x',
          ]),
        )

        expect(await problemOf(store.put(mountInput('m1', 'turma', entries, 2)))).toEqual({
          kind: 'too-many-files',
          limit: CONTRACT_LIMITS.maxFiles,
        })
        await expectUntouched()
      })

      it('refuses a file larger than the limit', async () => {
        const big = 'x'.repeat(CONTRACT_LIMITS.maxFileBytes + 1)

        expect(
          await problemOf(store.put(mountInput('m1', 'turma', { 'courses/big.md': big }, 2))),
        ).toEqual({
          kind: 'too-large',
          path: 'courses/big.md',
          limit: CONTRACT_LIMITS.maxFileBytes,
        })
        await expectUntouched()
      })

      it('refuses files that together pass the limit', async () => {
        const part = 'x'.repeat(CONTRACT_LIMITS.maxFileBytes)
        const entries = { 'courses/a.md': part, 'courses/b.md': part, 'courses/c.md': part }

        expect(await problemOf(store.put(mountInput('m1', 'turma', entries, 2)))).toEqual({
          kind: 'too-large',
          path: null,
          limit: CONTRACT_LIMITS.maxTotalBytes,
        })
        await expectUntouched()
      })

      it('refuses a folder another mount already shows, by case and Unicode form too', async () => {
        for (const folder of ['turma', 'TURMA']) {
          expect(
            await problemOf(store.put(mountInput('m2', folder, { 'courses/course.md': 'x' }))),
          ).toEqual({ kind: 'folder-taken', folder, by: 'm1' })
        }
        await store.put(mountInput('a', 'Ação', { 'courses/course.md': 'x' }))
        expect(
          await problemOf(
            store.put(mountInput('m2', 'ação'.normalize('NFD'), { 'courses/course.md': 'x' })),
          ),
        ).toMatchObject({ kind: 'folder-taken', by: 'a' })

        // The mount itself keeps its folder when replaced.
        await store.put(mountInput('m1', 'Turma', kept))
        expect((await store.list()).map((manifest) => manifest.folder)).toEqual(['Ação', 'Turma'])
      })
    })

    describe('watch', () => {
      it('reports the ids each change touched, here and through another handle', async () => {
        const other = storage.open()
        const here: string[][] = []
        const there: string[][] = []
        const stopHere = store.watch((ids) => here.push(ids))
        const stopThere = other.watch((ids) => there.push(ids))

        await store.put(mountInput('m1', 'turma', { 'courses/course.md': 'x' }))
        await store.remove('m1')
        await expect.poll(() => here).toEqual([['m1'], ['m1']])
        await expect.poll(() => there).toEqual([['m1'], ['m1']])

        stopHere()
        stopThere()
        await store.put(mountInput('m2', 'outra', { 'courses/course.md': 'x' }))
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(here).toHaveLength(2)
        expect(there).toHaveLength(2)
      })

      it('does not report refused changes, nor removing a mount that is not there', async () => {
        const seen: string[][] = []
        const stop = store.watch((ids) => seen.push(ids))

        await problemOf(store.put(mountInput('m1', '..', { 'courses/course.md': 'x' })))
        await store.remove('missing')
        await new Promise((resolve) => setTimeout(resolve, 50))
        stop()
        expect(seen).toEqual([])
      })
    })

    describe('a mount replaced while it is read', () => {
      const v1 = { 'courses/course.md': 'primeira', 'courses/a.md': 'A1', 'questions/q.md': 'Q1' }
      const v2 = { 'courses/course.md': 'segunda', 'courses/b.md': 'B2' }

      it('gives every read one version whole, never a mix', async () => {
        await store.put(mountInput('m1', 'turma', v1))
        const reader = storage.open()

        for (let round = 0; round < 25; round += 1) {
          const next = round % 2 === 0 ? v2 : v1
          const [before, , after, file] = await Promise.all([
            texts(reader, 'm1'),
            store.put(mountInput('m1', 'turma', next, round + 2)),
            texts(reader, 'm1'),
            reader.readFile('m1', 'courses/course.md'),
          ])
          for (const seen of [before, after]) expect([v1, v2]).toContainEqual(seen)
          const text = file === null ? null : decoder.decode(file.bytes)
          expect(['primeira', 'segunda']).toContain(text)
        }
      })

      it('keeps one of two puts racing on the same mount, whole', async () => {
        await Promise.all([
          store.put(mountInput('m1', 'turma', v1)),
          storage.open().put(mountInput('m1', 'turma', v2, 2)),
        ])

        expect([v1, v2]).toContainEqual(await texts(store, 'm1'))
        const [manifest] = await store.list()
        expect(manifest?.files.map((file) => file.path)).toEqual(
          Object.keys((await texts(store, 'm1')) ?? {}).sort(),
        )
      })
    })
  })
}
