import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openNodeFolderVault } from '@/platform/node/folder'
import { createIndex, createMemoryIndexCache } from '@/vault'
import { readRoadmap } from '@/vault/roadmap-format'
import { listTrash } from '@/vault/trash'
import { createVault } from '@/vault/vault'
import { TRACKS_LIST } from '@/vault/contrib/tracks-queries'

// The server as the person runs it: `npm run build:mcp`'s bundle, started by node over stdio and
// driven by the SDK's own client, on a vault the app's createVault made in a temporary folder. What
// it writes is then read back with the app's index.

const repo = fileURLToPath(new URL('../..', import.meta.url))
let work: string
let server: string

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'study-dom-stdio-'))
  const outDir = join(work, 'build')
  await build({
    configFile: join(repo, 'vite.mcp.config.ts'),
    root: repo,
    logLevel: 'warn',
    build: { outDir, emptyOutDir: true },
  })
  server = join(outDir, 'study-dom-mcp.js')
}, 120_000)

afterAll(async () => {
  await rm(work, { recursive: true, force: true })
})

async function connect(vault: string) {
  const stderr: string[] = []
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [server, '--vault', vault],
    env: { PATH: process.env['PATH'] ?? '' },
    stderr: 'pipe',
  })
  transport.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()))
  const client = new Client({ name: 'stdio-test', version: '1.0.0' })
  await client.connect(transport)
  return { client, stderr }
}

describe('the built server over stdio', () => {
  it('is one file that starts with a shebang and carries the SDK', async () => {
    const text = await readFile(server, 'utf8')
    expect(text.startsWith('#!/usr/bin/env node\n')).toBe(true)
    expect(text).not.toMatch(/from "@modelcontextprotocol\//u)
  })

  it('creates and edits a roadmap the app reads, and reads a course the person has', async () => {
    const vault = join(work, 'Cofre de teste')
    await mkdir(vault)
    const setup = await openNodeFolderVault(vault)
    await createVault(setup, new Date(Date.UTC(2026, 11, 1)))
    await mkdir(join(vault, 'courses', 'Rust na prática'), { recursive: true })
    await writeFile(
      join(vault, 'courses', 'Rust na prática', 'course.md'),
      '---\ntype: course\nid: c-rust\ntitle: Rust na prática\n---\n## Começo\n\n- [[01-ola|Olá]]\n',
    )
    await writeFile(
      join(vault, 'courses', 'Rust na prática', '01-ola.md'),
      '---\ntype: lesson\nid: l-1\ncourse: c-rust\ntitle: Olá\n---\nUm programa em Rust começa em `main`.\n',
    )

    const { client, stderr } = await connect(vault)
    try {
      expect(client.getServerVersion()?.name).toBe('iztu')
      expect((await client.listTools()).tools).toHaveLength(8)

      const roadmap = await client.callTool({
        name: 'create_roadmap',
        arguments: {
          title: 'Rust do zero',
          category: 'Linguagens',
          blocks: [
            {
              title: 'Base',
              text: 'Instalar e rodar o primeiro programa.',
              topics: [{ title: 'Cargo' }, { title: 'Tipos' }],
              resources: [{ title: 'The Book', url: 'https://doc.rust-lang.org/book/' }],
            },
            {
              title: 'Posse',
              topics: [{ title: 'Empréstimos', subtopics: [{ title: 'Tempo de vida' }] }],
            },
          ],
        },
      })
      expect(roadmap.isError).not.toBe(true)

      const refused = await client.callTool({
        name: 'create_roadmap',
        arguments: { title: 'x', blocks: [] },
      })
      expect(refused.isError).toBe(true)

      const lesson = await textOf(client, 'get_course', {
        course: 'Rust na prática',
        lesson: 'Olá',
      })
      expect(lesson).toContain('Um programa em Rust começa em `main`.')

      const map = await textOf(client, 'get_roadmap', { roadmap: 'Rust do zero' })
      const editedRoadmap = await client.callTool({
        name: 'update_roadmap',
        arguments: {
          roadmap: 'Rust do zero',
          revision: revisionIn(map),
          blocks: [
            { key: 'base', title: 'Base', topics: [{ key: 'cargo', title: 'Cargo' }] },
            { key: 'posse', title: 'Posse e empréstimos' },
          ],
          removeBlocks: ['tipos', 'emprestimos', 'tempo-de-vida'],
        },
      })
      expect(editedRoadmap.isError).not.toBe(true)

      const stale = await client.callTool({
        name: 'update_roadmap',
        arguments: { roadmap: 'Rust do zero', revision: revisionIn(map), title: 'Outro' },
      })
      expect(stale.isError).toBe(true)
    } finally {
      await client.close()
    }
    expect(stderr.join('')).toBe('')

    const index = createIndex(await openNodeFolderVault(vault), 'check', createMemoryIndexCache())
    try {
      const [track] = await index.contribution(TRACKS_LIST)
      expect(track).toMatchObject({ path: 'tracks/Rust do zero.md', category: 'Linguagens' })
      expect(track?.nodes.map((node) => [node.key, node.title])).toEqual([
        ['base', 'Base'],
        ['cargo', 'Cargo'],
        ['posse', 'Posse e empréstimos'],
      ])
      const text = (await setup.readText('tracks/Rust do zero.md')).text
      expect(readRoadmap(text).format).toBe('roadmap')
      // The course is read, never written: only the roadmap's previous version is in the trash.
      expect((await listTrash(setup)).map((item) => item.originalPath)).toEqual([
        'tracks/Rust do zero.md',
      ])
      expect((await setup.readText('courses/Rust na prática/01-ola.md')).text).toContain(
        'começa em `main`',
      )
    } finally {
      index.dispose()
    }
  }, 60_000)

  it('tells the model when the folder is not a vault', async () => {
    const { client } = await connect(work)
    try {
      const result = await client.callTool({ name: 'vault_overview', arguments: {} })
      expect(result.isError).toBe(true)
    } finally {
      await client.close()
    }
  }, 30_000)
})

async function textOf(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const result = await client.callTool({ name, arguments: args })
  const [first] = result.content as { type: string; text?: string }[]
  return first?.text ?? ''
}

function revisionIn(text: string): string {
  const revision = /Revisão: ([0-9a-f]{32})/u.exec(text)?.[1]
  if (revision === undefined) throw new Error(`no revision in: ${text}`)
  return revision
}
