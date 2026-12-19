import { describe, expect, it } from 'vitest'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { VaultFsError, type VaultFS, type WriteOptions } from '@/platform/types'
import { readFrontmatter } from './indexer/frontmatter'
import { splitFrontmatter } from './notes'
import { BUNDLE_END, PACKAGE_LIMITS, bundleSeparator, formatBundle } from './package-format'
import {
  importPackage,
  inspectPackage,
  type ImportResult,
  type PackageCheck,
  type PackageInput,
} from './packages'
import { expectUntouched, files, withHooks } from './testing/fs-helpers'
import { buildZip, deflatedZeros } from './testing/raw-zip'
import { writeZip } from './zip'

// Content packages bring problems into problems/. Since Cursos' area went (2026-12-19) a package
// that carries a course (anything under courses/) is refused whole, with one clear problem per
// course folder, and nothing of it is written: the courses already in the vault stay as they are.

const problemMd = (id?: string, title = 'Soma') =>
  [
    '---',
    'type: problem',
    ...(id === undefined ? [] : [`id: ${id}`]),
    `title: ${title}`,
    '---',
    'Some.',
    '',
  ].join('\n')

const tests = '{"v":1,"entry":"soma","cases":[{"id":"a","args":[[1,2]],"expected":3}]}'

const courseMd = '---\ntype: course\ntitle: Heaps\n---\n## Base\n\n- [[01-intro|Introdução]]\n'
const lessonMd = '---\ntype: lesson\ntitle: Introdução\n---\nTexto.\n'

function text(fileList: { path: string; text: string }[]): PackageInput {
  return { kind: 'text', text: formatBundle(fileList) }
}

const problemPackage = (id?: string) =>
  text([
    { path: 'problems/soma/problem.md', text: problemMd(id) },
    { path: 'problems/soma/tests.json', text: tests },
    { path: 'problems/soma/solutions/solucao.py', text: 'def soma(xs):\n    return sum(xs)\n' },
  ])

const encode = (value: string) => new TextEncoder().encode(value)

/** A handle that records the options of every write. */
function recording(fs: VaultFS): {
  fs: VaultFS
  writes: { path: string; opts: WriteOptions | undefined }[]
} {
  const writes: { path: string; opts: WriteOptions | undefined }[] = []
  return {
    writes,
    fs: withHooks(fs, {
      beforeWrite: (path, opts) => {
        writes.push({ path, opts })
      },
    }),
  }
}

async function imported(fs: VaultFS, input: PackageInput) {
  const result = await importPackage(fs, input)
  if (result.status !== 'imported') throw new Error(JSON.stringify(result.problems))
  return result
}

const idOf = (textValue: string) => readFrontmatter(splitFrontmatter(textValue).frontmatterRaw).id

describe('importPackage: a course is no longer imported', () => {
  it('refuses a package with a course, one problem per course folder, and writes nothing', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('courses/heap/course.md', courseMd)
    const package_ = text([
      { path: 'problems/soma/problem.md', text: problemMd() },
      { path: 'courses/heap/course.md', text: courseMd },
      { path: 'courses/heap/01-intro.md', text: lessonMd },
      { path: 'courses/Grafos/01-bfs.md', text: lessonMd },
    ])
    const runs: ((fs: VaultFS, input: PackageInput) => Promise<PackageCheck | ImportResult>)[] = [
      inspectPackage,
      importPackage,
    ]
    for (const run of runs) {
      const result = await expectUntouched(fs, () => run(fs, package_))
      expect(result).toMatchObject({ status: 'invalid' })
      if (result.status !== 'invalid') return
      expect(result.problems.map((problem) => [problem.path, problem.code])).toEqual([
        ['courses/heap', 'course'],
        ['courses/Grafos', 'course'],
      ])
    }
  })

  it('refuses a course in a .zip without reading its files, whatever they hold', async () => {
    const fs = createMemoryVaultFS()
    const zip = writeZip([
      { path: 'courses/heap/course.md', bytes: encode(courseMd), mtime: 0 },
      { path: 'courses/heap/assets/figura.png', bytes: Uint8Array.of(1, 2, 3), mtime: 0 },
      { path: 'courses/heap/01-intro.md', bytes: Uint8Array.of(0xff, 0xfe), mtime: 0 },
      {
        path: 'courses/heap/02-grande.md',
        bytes: new Uint8Array(PACKAGE_LIMITS.maxTextBytes + 1),
        mtime: 0,
      },
      { path: 'problems/soma/problem.md', bytes: encode(problemMd()), mtime: 0 },
    ])
    const result = await expectUntouched(fs, () => importPackage(fs, { kind: 'zip', bytes: zip }))
    expect(result).toMatchObject({
      status: 'invalid',
      problems: [{ path: 'courses/heap', code: 'course' }],
    })
    if (result.status === 'invalid') expect(result.problems).toHaveLength(1)
  })

  it('tells a course in any case of the folder’s name, and a file right in courses/ as a path', async () => {
    const fs = createMemoryVaultFS()
    const result = await importPackage(
      fs,
      text([
        { path: 'Courses/heap/course.md', text: courseMd },
        { path: 'courses/solto.md', text: lessonMd },
      ]),
    )
    expect(result).toMatchObject({
      status: 'invalid',
      problems: [
        { path: 'Courses/heap', code: 'course' },
        { path: 'courses/solto.md', code: 'path' },
      ],
    })
    expect(await files(fs)).toEqual({})
  })
})

describe('importPackage: what goes in', () => {
  it('creates a problem, keeps its files as they are, each write a creation', async () => {
    const vault = createMemoryVaultFS()
    const { fs, writes } = recording(vault)
    const result = await imported(fs, problemPackage('P1'))
    expect(result.groups).toEqual([
      {
        kind: 'problem',
        from: 'problems/soma',
        to: 'problems/soma',
        outcome: 'created',
        files: [
          { from: 'problems/soma/problem.md', to: 'problems/soma/problem.md', outcome: 'created' },
          { from: 'problems/soma/tests.json', to: 'problems/soma/tests.json', outcome: 'created' },
          {
            from: 'problems/soma/solutions/solucao.py',
            to: 'problems/soma/solutions/solucao.py',
            outcome: 'created',
          },
        ],
      },
    ])
    expect(writes.map((write) => write.opts)).toEqual([
      { ifUnchanged: null },
      { ifUnchanged: null },
      { ifUnchanged: null },
    ])
    expect(await files(vault)).toEqual({
      'problems/soma/problem.md': problemMd('P1'),
      'problems/soma/tests.json': `${tests}\n`,
      'problems/soma/solutions/solucao.py': 'def soma(xs):\n    return sum(xs)\n',
    })
    expect(result.ids).toEqual([])
  })

  it('gives a problem without an id one, right after its type', async () => {
    const fs = createMemoryVaultFS()
    const result = await imported(fs, problemPackage())
    const written = (await fs.readText('problems/soma/problem.md')).text
    expect(written).toMatch(/^---\ntype: problem\nid: [0-7][0-9A-HJKMNP-TV-Z]{25}\ntitle: Soma\n/u)
    expect(result.ids).toEqual([
      { path: 'problems/soma/problem.md', where: 'id', to: idOf(written), reason: 'missing' },
    ])
  })

  it('writes nothing for a package with any problem, and says what is wrong per file', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('notes/a.md', 'mine\n')
    const bad = text([
      { path: 'notes/fora.md', text: 'x' },
      { path: '.studydom/log/x.jsonl', text: 'x' },
      { path: 'problems/../notes/a.md', text: 'x' },
      { path: 'problems/soma/x.txt', text: 'x' },
      { path: 'problems/soma/tests.json', text: '{"v":1,"entry":"class","cases":[]}' },
      { path: 'problems/soma/solutions/s.py', text: '  ' },
      { path: 'problems/outro/solutions/s.rb', text: 'x' },
      { path: 'problems/titulo/problem.md', text: '---\ntype: problem\ntitle: [\n---\n' },
    ])
    const result = await expectUntouched(fs, () => importPackage(fs, bad))
    expect(result.status).toBe('invalid')
    if (result.status !== 'invalid') return
    expect(result.problems.map((problem) => [problem.path, problem.code, problem.where])).toEqual([
      ['problems/soma/solutions/s.py', 'empty', undefined],
      ['notes/fora.md', 'path', undefined],
      ['.studydom/log/x.jsonl', 'path', undefined],
      ['problems/../notes/a.md', 'path', undefined],
      ['problems/soma/x.txt', 'type', undefined],
      ['problems/soma/tests.json', 'content', 'entry'],
      ['problems/outro/solutions/s.rb', 'type', undefined],
      ['problems/titulo/problem.md', 'content', 'frontmatter'],
      ['problems/soma', 'content', undefined],
    ])
    expect(
      result.problems.every((problem) => problem.line !== undefined || !problem.path.includes('.')),
    ).toBe(true)
  })

  it('refuses a cut-off reply, and imports nothing of it', async () => {
    const fs = createMemoryVaultFS()
    const whole = formatBundle([
      { path: 'problems/soma/problem.md', text: problemMd() },
      { path: 'problems/soma/tests.json', text: tests },
    ])
    const cut = whole.slice(0, whole.indexOf('"cases"'))
    const result = await expectUntouched(fs, () => importPackage(fs, { kind: 'text', text: cut }))
    expect(result).toMatchObject({ status: 'invalid', problems: [{ code: 'truncated' }] })
  })

  it('reads zips within their limits and refuses bombs, unsafe paths and what is not text', async () => {
    const fs = createMemoryVaultFS()
    const zip = writeZip([
      {
        path: 'problems/soma/problem.md',
        bytes: encode(problemMd('P1').replaceAll('\n', '\r\n')),
        mtime: 0,
      },
      { path: 'problems/soma/tests.json', bytes: encode(`\uFEFF${tests}`), mtime: 0 },
      { path: '__MACOSX/problems/._x', bytes: encode('x'), mtime: 0 },
      { path: 'problems/soma/.DS_Store', bytes: encode('x'), mtime: 0 },
      { path: 'problems/soma/._problem.md', bytes: encode('x'), mtime: 0 },
      { path: 'problems/soma/.localized', bytes: encode('x'), mtime: 0 },
    ])
    const result = await imported(fs, { kind: 'zip', bytes: zip })
    expect(result.notices).toHaveLength(4)
    expect(Object.keys(await files(fs)).sort()).toEqual([
      'problems/soma/problem.md',
      'problems/soma/tests.json',
    ])
    expect((await fs.readText('problems/soma/problem.md')).text).not.toContain('\r')
    expect((await fs.readText('problems/soma/tests.json')).text.startsWith('{')).toBe(true)

    const other = createMemoryVaultFS()
    const bomb = buildZip([
      {
        name: 'problems/a/problem.md',
        method: 8,
        stored: deflatedZeros(PACKAGE_LIMITS.maxTextBytes + 1),
        declaredSize: 10,
      },
    ])
    expect(
      await expectUntouched(other, () => importPackage(other, { kind: 'zip', bytes: bomb })),
    ).toMatchObject({ status: 'invalid', problems: [{ code: 'format' }] })
    const big = buildZip([
      { name: 'problems/a/problem.md', data: new Uint8Array(PACKAGE_LIMITS.maxTextBytes + 1) },
    ])
    expect(await importPackage(other, { kind: 'zip', bytes: big })).toMatchObject({
      problems: [{ code: 'size' }],
    })
    const traversal = buildZip([{ name: '../problems/a/problem.md', data: encode('x') }])
    expect(await importPackage(other, { kind: 'zip', bytes: traversal })).toMatchObject({
      problems: [{ code: 'path' }],
    })
    expect(await importPackage(other, { kind: 'zip', bytes: encode('não é zip') })).toMatchObject({
      problems: [{ code: 'format' }],
    })
    const binary = writeZip([
      { path: 'problems/soma/problem.md', bytes: encode(problemMd()), mtime: 0 },
      { path: 'problems/soma/figura.png', bytes: Uint8Array.of(0x89, 0x50), mtime: 0 },
      { path: 'problems/soma/tests.json', bytes: Uint8Array.of(0xff, 0xfe), mtime: 0 },
    ])
    expect(await importPackage(other, { kind: 'zip', bytes: binary })).toMatchObject({
      problems: [
        { path: 'problems/soma/figura.png', code: 'type' },
        { path: 'problems/soma/tests.json', code: 'encoding' },
      ],
    })
    expect(await files(other)).toEqual({})
  })

  it('applies the limits on count and size', async () => {
    const fs = createMemoryVaultFS()
    const small = { ...PACKAGE_LIMITS, maxFiles: 1, maxTotalBytes: 50, maxInputBytes: 400 }
    expect(
      await importPackage(fs, problemPackage(), { ...small, maxInputBytes: 100 }),
    ).toMatchObject({
      problems: [{ code: 'size' }],
    })
    const two = text([
      { path: 'problems/a/problem.md', text: problemMd() },
      { path: 'problems/b/problem.md', text: problemMd() },
    ])
    expect(await importPackage(fs, two, { ...small, maxInputBytes: 10_000 })).toMatchObject({
      problems: [{ code: 'limit' }],
    })
    expect(
      await importPackage(fs, problemPackage(), { ...PACKAGE_LIMITS, maxTotalBytes: 50 }),
    ).toMatchObject({ problems: [{ code: 'limit' }] })
    expect(
      await importPackage(fs, problemPackage(), { ...PACKAGE_LIMITS, maxTextBytes: 50 }),
    ).toMatchObject({ problems: [{ path: 'problems/soma/tests.json', code: 'size' }] })
    const zip = writeZip([
      { path: 'problems/a/problem.md', bytes: encode(problemMd()), mtime: 0 },
      { path: 'problems/b/problem.md', bytes: encode(problemMd()), mtime: 0 },
    ])
    expect(
      await importPackage(fs, { kind: 'zip', bytes: zip }, { ...small, maxInputBytes: 100 }),
    ).toMatchObject({ problems: [{ code: 'size' }] })
    expect(
      await importPackage(fs, { kind: 'zip', bytes: zip }, { ...small, maxInputBytes: 10_000 }),
    ).toMatchObject({ problems: [{ code: 'limit' }] })
    expect(
      await importPackage(
        fs,
        { kind: 'zip', bytes: zip },
        { ...PACKAGE_LIMITS, maxTotalBytes: 60 },
      ),
    ).toMatchObject({ problems: [{ code: 'limit' }] })
    expect(await importPackage(fs, { kind: 'zip', bytes: writeZip([]) })).toMatchObject({
      problems: [{ code: 'format', message: 'the package has no file' }],
    })
    expect(await files(fs)).toEqual({})
  })
})

describe('importPackage: never over what is there', () => {
  it('skips a package already imported, even one whose id was assigned', async () => {
    const fs = createMemoryVaultFS()
    await imported(fs, problemPackage())
    const before = await files(fs)
    const again = await expectUntouched(fs, () => imported(fs, problemPackage()))
    expect(again.groups.map((group) => [group.to, group.outcome])).toEqual([
      ['problems/soma', 'skipped'],
    ])
    expect(again.ids).toEqual([])
    expect(await files(fs)).toEqual(before)
  })

  it('puts a different problem beside the existing one, with an id of its own', async () => {
    const fs = createMemoryVaultFS()
    await imported(fs, problemPackage('P1'))
    await fs.write('problems/soma/solutions/minha.ts', 'export {}\n')
    const before = await files(fs)
    const changed = text([
      { path: 'problems/soma/problem.md', text: problemMd('P1') },
      { path: 'problems/soma/tests.json', text: tests.replace('3}', '4}') },
    ])
    const result = await imported(fs, changed)
    expect(result.groups.map((group) => [group.to, group.outcome])).toEqual([
      ['problems/soma 2', 'beside'],
    ])
    expect(result.ids).toMatchObject([
      { path: 'problems/soma 2/problem.md', from: 'P1', reason: 'taken' },
    ])
    const after = await files(fs)
    for (const [path, content] of Object.entries(before)) expect(after[path]).toBe(content)
    // A third import goes to the next free number.
    const third = await imported(fs, changed)
    expect(third.groups[0]?.to).toBe('problems/soma 3')
  })

  it('replaces an id repeated inside the package', async () => {
    const fs = createMemoryVaultFS()
    const result = await imported(
      fs,
      text([
        { path: 'problems/a/problem.md', text: problemMd('SAME', 'A') },
        { path: 'problems/b/problem.md', text: problemMd('SAME', 'B') },
      ]),
    )
    expect(result.ids.map((change) => [change.path, change.from, change.reason])).toEqual([
      ['problems/b/problem.md', 'SAME', 'repeated'],
    ])
    const written = await files(fs)
    expect(idOf(written['problems/a/problem.md'] ?? '')).toBe('SAME')
    expect(idOf(written['problems/b/problem.md'] ?? '')).not.toBe('SAME')
  })

  it('places the package beside a file that took the folder name', async () => {
    const fs = createMemoryVaultFS()
    await fs.write('problems/soma', 'um arquivo\n')
    const result = await imported(fs, problemPackage())
    expect(result.groups[0]?.to).toBe('problems/soma 2')
  })

  it('moves to the next number when another writer claims the folder while importing', async () => {
    const vault = createMemoryVaultFS()
    let raced = false
    const fs = withHooks(vault, {
      beforeWrite: async (path) => {
        if (!raced && path === 'problems/soma/problem.md') {
          raced = true
          await vault.write('problems/soma/problem.md', 'de outra aba\n')
        }
      },
    })
    const result = await imported(fs, problemPackage('P1'))
    expect(result.groups.map((group) => [group.to, group.outcome])).toEqual([
      ['problems/soma 2', 'beside'],
    ])
    expect((await vault.readText('problems/soma/problem.md')).text).toBe('de outra aba\n')
    expect(Object.keys(await files(vault)).sort()).toEqual([
      'problems/soma 2/problem.md',
      'problems/soma 2/solutions/solucao.py',
      'problems/soma 2/tests.json',
      'problems/soma/problem.md',
    ])
  })

  it('stops at a storage failure and reports what was written', async () => {
    const vault = createMemoryVaultFS()
    const fs = withHooks(vault, {
      beforeWrite: (path) => {
        if (path.endsWith('b/tests.json')) throw new VaultFsError('quota', path)
      },
    })
    const result = await imported(
      fs,
      text([
        { path: 'problems/a/problem.md', text: problemMd('A') },
        { path: 'problems/b/problem.md', text: problemMd('B') },
        { path: 'problems/b/tests.json', text: tests },
      ]),
    )
    expect(result.failed).toMatchObject({ path: 'problems/b/tests.json' })
    expect(result.groups.map((group) => [group.to, group.files.map((file) => file.to)])).toEqual([
      ['problems/a', ['problems/a/problem.md']],
      ['problems/b', ['problems/b/problem.md']],
    ])
    expect(Object.keys(await files(vault)).sort()).toEqual([
      'problems/a/problem.md',
      'problems/b/problem.md',
    ])
  })

  it('leaves a file that appeared meanwhile alone', async () => {
    const vault = createMemoryVaultFS()
    const fs = withHooks(vault, {
      beforeWrite: async (path) => {
        if (path === 'problems/soma/tests.json') await vault.write(path, 'de outra aba\n')
      },
    })
    const result = await imported(fs, problemPackage('P1'))
    expect(result.failed?.path).toBe('problems/soma/tests.json')
    expect((await vault.readText('problems/soma/tests.json')).text).toBe('de outra aba\n')
  })

  it('says what importing would do without writing', async () => {
    const fs = createMemoryVaultFS()
    const result = await expectUntouched(fs, () => inspectPackage(fs, problemPackage()))
    expect(result).toMatchObject({
      status: 'ready',
      groups: [{ to: 'problems/soma', outcome: 'created' }],
    })
    expect(await inspectPackage(fs, { kind: 'text', text: 'nada' })).toMatchObject({
      status: 'invalid',
    })
  })
})

describe('the text form, end to end', () => {
  it('imports a reply wrapped in a chat preamble and a code fence', async () => {
    const fs = createMemoryVaultFS()
    const reply = `Claro! Segue o pacote.\n\n\`\`\`\n${bundleSeparator('problems/soma/problem.md')}\n${problemMd()}\n${BUNDLE_END}\n\`\`\`\n`
    const result = await imported(fs, { kind: 'text', text: reply })
    expect(result.notices.map((notice) => notice.message)).toEqual([
      '1 line(s) before the first file were ignored',
    ])
    expect(Object.keys(await files(fs))).toEqual(['problems/soma/problem.md'])
  })
})
