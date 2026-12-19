import type { VaultFS, VaultPath, WriteOptions } from '@/platform/types'
import { isInMetaDir } from '@/vault/names'
import { normalizePath, pathKey } from '@/vault/paths'
import { isTrackPath } from '@/vault/tracks'
import { TRASH_DIR } from '@/vault/trash'

// The rules of the second writer (docs/architecture.md, "Servidor MCP"), enforced under every
// tool rather than trusted to each of them. The server writes roadmaps only (since 2026-12-19 it no
// longer creates nor edits courses and lessons, which it still reads):
// - it creates files only in tracks/;
// - it writes over a roadmap in tracks/, and only over the exact version it read (`ifUnchanged`
//   with a stat);
// - in .studydom/ it only creates the files of a trash item (`trash/<ULID>/files/<path>` for a
//   file it may write over, and `trash/<ULID>/manifest.json`): the previous version of what it
//   replaces is kept there, as the app keeps what it deletes;
// - it never moves nor removes anything, never writes the log or the settings, never writes
//   without a condition, and does not watch the folder (each call reads it afresh).

/** A write the second writer's rules do not allow: a fault of the server, never of the input. */
export class SecondWriterRefusal extends Error {
  constructor(what: string) {
    super(`the MCP server may not ${what}`)
    this.name = 'SecondWriterRefusal'
  }
}

/** A ULID, the name of a trash item. */
const TRASH_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/u

/**
 * What a path in the trash is: the payload of item `id` holding the vault path `original`, the
 * manifest of item `id`, or null for anything else.
 */
function trashPart(
  path: VaultPath,
): { kind: 'payload'; id: string; original: VaultPath } | { kind: 'manifest'; id: string } | null {
  const prefix = `${pathKey(TRASH_DIR)}/`
  if (!pathKey(path).startsWith(prefix)) return null
  const [id = '', part = '', ...rest] = path.slice(prefix.length).split('/')
  if (!TRASH_ID.test(id)) return null
  if (part === 'manifest.json' && rest.length === 0) return { kind: 'manifest', id }
  if (part !== 'files' || rest.length === 0) return null
  return { kind: 'payload', id, original: rest.join('/') }
}

function normalized(input: VaultPath, what: string): VaultPath {
  try {
    return normalizePath(input)
  } catch {
    throw new SecondWriterRefusal(`${what} "${input}"`)
  }
}

function checkWrite(input: VaultPath, options: WriteOptions | undefined): void {
  const path = normalized(input, 'write')
  const expected = options?.ifUnchanged
  if (isInMetaDir(path)) {
    const part = trashPart(path)
    const allowed =
      expected === null &&
      part !== null &&
      (part.kind === 'manifest' || (!isInMetaDir(part.original) && isTrackPath(part.original)))
    if (!allowed) throw new SecondWriterRefusal(`write in .studydom/ ("${path}")`)
    return
  }
  if (expected === null) {
    if (isTrackPath(path)) return
    throw new SecondWriterRefusal(`create "${path}"`)
  }
  if (expected !== undefined && isTrackPath(path)) return
  throw new SecondWriterRefusal(`write over "${path}"`)
}

export function secondWriter(fs: VaultFS): VaultFS {
  return {
    list: (dir, opts) => fs.list(dir, opts),
    stat: (path) => fs.stat(path),
    readText: (path) => fs.readText(path),
    readBytes: (path) => fs.readBytes(path),
    write: async (path, data, opts) => {
      checkWrite(path, opts)
      return fs.write(path, data, opts)
    },
    rename: (from, to) => Promise.reject(new SecondWriterRefusal(`move "${from}" to "${to}"`)),
    remove: (path) => Promise.reject(new SecondWriterRefusal(`remove "${path}"`)),
    watch: () => () => undefined,
  }
}
