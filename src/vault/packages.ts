import { isMap, isScalar, parseDocument } from 'yaml'
import { isVaultFsError, type VaultFS, type VaultPath } from '@/platform/types'
import { COURSES_DIR } from './course-format'
import { readFrontmatter } from './indexer/frontmatter'
import { numberedName } from './names'
import { splitFrontmatter } from './notes'
import { PACKAGE_LIMITS, parseBundle, type PackageLimits } from './package-format'
import { basename, isSystemClutter, joinPath, normalizePath, pathKey } from './paths'
import {
  PROBLEMS_DIR,
  PROBLEM_FILE,
  SOLUTIONS_DIR,
  TESTS_FILE,
  TESTS_LIMITS,
  parseTests,
  readProblemFrontmatter,
  solutionLang,
} from './problems'
import { ZipFormatError, extractBytes, readZipEntries } from './zip'

// Content packages: problems made elsewhere (by the owner, or generated for them) and brought into
// the vault. Everything is checked before anything is written; a package with any problem writes
// nothing. Importing never overwrites or deletes: every write is a creation (`ifUnchanged: null`).
// Courses were imported too until Cursos' area went (2026-12-19): a package that still carries one
// (anything under courses/) is refused whole, one problem per course folder, its files never
// decoded. Loads the YAML library: page code reaches this module only through modules it loads on
// demand.

export type PackageInput = { kind: 'zip'; bytes: Uint8Array } | { kind: 'text'; text: string }

/**
 * Why a package cannot be imported. `format`: not a readable package; `truncated`: the text has
 * no end line; `empty`, `duplicate`: a file of the text form; `size`, `limit`: above
 * PACKAGE_LIMITS; `path`: a path outside problems/<folder>/, or not a valid vault path; `type`: a
 * file of a kind packages do not carry there; `encoding`: not UTF-8 text; `content`: the file is
 * not what its format says (`where` names the field); `course`: a course folder (courses/<folder>),
 * which the app no longer imports.
 */
export interface PackageProblem {
  /** The path in the package, or '' for the package as a whole. */
  path: string
  /** 1-based line in the pasted text, for the text form. */
  line?: number
  where?: string
  code:
    | 'format'
    | 'truncated'
    | 'empty'
    | 'duplicate'
    | 'size'
    | 'limit'
    | 'path'
    | 'type'
    | 'encoding'
    | 'content'
    | 'course'
  message: string
}

/** Something left out or worth knowing that does not stop the import. */
export interface PackageNotice {
  path: string
  line?: number
  message: string
}

type Role = 'problem' | 'tests' | 'solution'

interface PackageFile {
  path: VaultPath
  bytes: Uint8Array
  /** Normalized text (LF, no byte order mark); null when the file is not UTF-8 text. */
  text: string | null
  line?: number
}

interface CheckedFile extends PackageFile {
  role: Role
  /** The file name inside its problem's folder: 'problem.md', 'tests.json', 'solutions/a.py'. */
  inner: string
}

interface Group {
  /** The folder name as the package spells it. */
  folder: string
  files: CheckedFile[]
}

export type ImportOutcome = 'created' | 'skipped' | 'beside'

export interface ImportedFile {
  /** The path in the package. */
  from: VaultPath
  /** Where it is (or would be) in the vault. */
  to: VaultPath
  /** created: a new file; skipped: the vault already has exactly this file there; beside: the
   * vault had a different file there, so this one went to a numbered name next to it. */
  outcome: 'created' | 'skipped' | 'beside'
}

/** One problem folder of the package and where it went. */
export interface ImportedGroup {
  kind: 'problem'
  /** 'problems/<folder>' as the package names it. */
  from: VaultPath
  /** The folder in the vault. */
  to: VaultPath
  /**
   * created: a new folder; skipped: the folder already holds exactly these files; beside: the
   * folder held something different, so the package went to a new numbered folder next to it.
   */
  outcome: ImportOutcome
  files: ImportedFile[]
}

/** An id written into the imported copy because the package's could not be kept. */
export interface IdChange {
  /** The file in the vault. */
  path: VaultPath
  /** The field: 'id'. */
  where: string
  from?: string
  to: string
  /** missing: none or unusable; repeated: an earlier one in the package has it; taken: another
   * file of the vault has it. */
  reason: 'missing' | 'repeated' | 'taken'
}

export type PackageCheck =
  | { status: 'invalid'; problems: PackageProblem[]; notices: PackageNotice[] }
  /** What importing now would do. */
  | { status: 'ready'; groups: ImportedGroup[]; ids: IdChange[]; notices: PackageNotice[] }

export type ImportResult =
  | { status: 'invalid'; problems: PackageProblem[]; notices: PackageNotice[] }
  | {
      status: 'imported'
      groups: ImportedGroup[]
      ids: IdChange[]
      notices: PackageNotice[]
      /** A write failed: the files before it are in the vault, the rest were not written. */
      failed?: { path: VaultPath; message: string }
    }

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
/** Numbered names tried before giving up on finding a free one. */
const MAX_NUMBER = 1000
const JUNK = /^(?:\.DS_Store|Thumbs\.db|desktop\.ini)$/iu

function normalizeText(text: string): string {
  return (text.startsWith('﻿') ? text.slice(1) : text).replace(/\r\n?/gu, '\n')
}

/**
 * 'courses/<folder>' as the package spells it, for a path inside a course folder; null otherwise.
 * Such a path is refused whole, whatever its file holds, so its bytes are never read.
 */
function courseFolderOf(path: string): string | null {
  const parts = path.split('/')
  if (parts.length < 3 || pathKey(parts[0] ?? '') !== COURSES_DIR) return null
  const [root = '', folder = ''] = parts
  if (folder === '' || folder === '.' || folder === '..') return null
  return `${root}/${folder}`
}

const COURSE_REFUSED =
  'the app no longer imports courses: a course already in the vault stays as it is, and opens as notes'

// ---- reading the two forms --------------------------------------------------------------------

interface ReadPackage {
  files: PackageFile[]
  problems: PackageProblem[]
  notices: PackageNotice[]
}

function readZip(bytes: Uint8Array, limits: PackageLimits): ReadPackage {
  const read: ReadPackage = { files: [], problems: [], notices: [] }
  const fail = (code: PackageProblem['code'], message: string, path = '') => {
    read.problems.push({ path, code, message })
    return read
  }
  if (bytes.length > limits.maxInputBytes) {
    return fail('size', `the file is larger than ${String(limits.maxInputBytes)} bytes`)
  }
  let entries
  try {
    entries = readZipEntries(bytes, limits.maxFiles * 4 + 16)
  } catch (error) {
    if (!(error instanceof ZipFormatError)) throw error
    const code =
      error.problem === 'unsafe-path' ? 'path' : error.problem === 'too-large' ? 'limit' : 'format'
    return fail(code, error.message)
  }
  const files = entries.filter((entry) => {
    if (entry.kind !== 'file') return false
    const junk = JUNK.test(basename(entry.path)) || entry.path.split('/').some(isSystemClutter)
    if (pathKey(entry.path).startsWith('__macosx/') || junk) {
      read.notices.push({
        path: entry.path,
        message: 'a file the system adds to archives; ignored',
      })
      return false
    }
    return true
  })
  if (files.length > limits.maxFiles) {
    return fail('limit', `more than ${String(limits.maxFiles)} files`)
  }
  let total = 0
  for (const entry of files) {
    // A course's file: refused by its path alone (classify), never extracted nor decoded.
    if (courseFolderOf(entry.path) !== null) {
      read.files.push({ path: entry.path, bytes: new Uint8Array(), text: null })
      continue
    }
    const max = limits.maxTextBytes
    if (entry.size > max) {
      read.problems.push({
        path: entry.path,
        code: 'size',
        message: `larger than ${String(max)} bytes`,
      })
      continue
    }
    if (total + entry.size > limits.maxTotalBytes) {
      return fail('limit', `more than ${String(limits.maxTotalBytes)} bytes in all`)
    }
    let data: Uint8Array
    try {
      data = extractBytes(bytes, entry)
    } catch (error) {
      if (!(error instanceof ZipFormatError)) throw error
      read.problems.push({ path: entry.path, code: 'format', message: error.message })
      continue
    }
    total += data.length
    try {
      const text = normalizeText(decoder.decode(data))
      read.files.push({ path: entry.path, bytes: encoder.encode(text), text })
    } catch {
      // Said once its path is known to be one packages carry ('type' first, else 'encoding').
      read.files.push({ path: entry.path, bytes: data, text: null })
    }
  }
  return read
}

function readText(input: string, limits: PackageLimits): ReadPackage {
  const read: ReadPackage = { files: [], problems: [], notices: [] }
  if (encoder.encode(input).length > limits.maxInputBytes) {
    read.problems.push({
      path: '',
      code: 'size',
      message: `the text is larger than ${String(limits.maxInputBytes)} bytes`,
    })
    return read
  }
  const bundle = parseBundle(input)
  for (const problem of bundle.problems) read.problems.push({ ...problem })
  for (const notice of bundle.notices) read.notices.push({ path: '', ...notice })
  if (bundle.files.length > limits.maxFiles) {
    read.problems.push({
      path: '',
      code: 'limit',
      message: `more than ${String(limits.maxFiles)} files`,
    })
    return read
  }
  let total = 0
  for (const file of bundle.files) {
    if (courseFolderOf(file.path) !== null) {
      read.files.push({ path: file.path, bytes: new Uint8Array(), text: null, line: file.line })
      continue
    }
    const bytes = encoder.encode(file.text)
    total += bytes.length
    if (bytes.length > limits.maxTextBytes) {
      read.problems.push({
        path: file.path,
        line: file.line,
        code: 'size',
        message: `larger than ${String(limits.maxTextBytes)} bytes`,
      })
      continue
    }
    read.files.push({ path: file.path, bytes, text: file.text, line: file.line })
  }
  if (total > limits.maxTotalBytes) {
    read.problems.push({
      path: '',
      code: 'limit',
      message: `more than ${String(limits.maxTotalBytes)} bytes in all`,
    })
  }
  return read
}

// ---- checking each file -----------------------------------------------------------------------

const ALLOWED =
  'only problems/<folder>/problem.md, problems/<folder>/tests.json and problems/<folder>/solutions/<name>.js|ts|py'

/** What a file of the package is: its problem's folder and its role there, or why it cannot be. */
function classify(
  file: PackageFile,
): { folder: string; role: Role; inner: string } | PackageProblem {
  const at = file.line === undefined ? {} : { line: file.line }
  const bad = (code: 'path' | 'type', message: string): PackageProblem => ({
    path: file.path,
    ...at,
    code,
    message,
  })
  let path: VaultPath
  try {
    path = normalizePath(file.path)
  } catch {
    return bad('path', 'not a valid vault path (names separated by "/", no reserved characters)')
  }
  const parts = path.split('/')
  if (pathKey(parts[0] ?? '') !== PROBLEMS_DIR || parts.length < 3) {
    return bad('path', `outside problems/<folder>/: ${ALLOWED}`)
  }
  const folder = parts[1] ?? ''
  const name = parts.at(-1) ?? ''
  const inner = parts.slice(2).join('/')
  const sub = parts.length === 4 ? pathKey(parts[2] ?? '') : null
  if (parts.length === 3 && pathKey(name) === PROBLEM_FILE)
    return { folder, role: 'problem', inner }
  if (parts.length === 3 && pathKey(name) === TESTS_FILE) return { folder, role: 'tests', inner }
  if (sub === SOLUTIONS_DIR && solutionLang(name) !== null)
    return { folder, role: 'solution', inner }
  return bad('type', ALLOWED)
}

function checkFile(file: CheckedFile, add: (where: string, message: string) => void): void {
  const text = file.text ?? ''
  switch (file.role) {
    case 'problem':
      for (const issue of readProblemFrontmatter(splitFrontmatter(text).frontmatterRaw).issues) {
        if (issue.field !== 'id') add(issue.field, issue.message)
      }
      return
    case 'tests': {
      if (file.bytes.length > TESTS_LIMITS.maxBytes) {
        add('', `larger than ${String(TESTS_LIMITS.maxBytes)} bytes`)
        return
      }
      let value: unknown
      try {
        value = JSON.parse(text)
      } catch (error) {
        add('', error instanceof Error ? error.message : String(error))
        return
      }
      const parsed = parseTests(value)
      if (!parsed.ok) for (const problem of parsed.problems) add(problem.where, problem.message)
      return
    }
    case 'solution':
      if (text.trim() === '') add('', 'the solution is empty')
      return
  }
}

function checkFiles(files: PackageFile[]): { groups: Group[]; problems: PackageProblem[] } {
  const problems: PackageProblem[] = []
  const groups = new Map<string, Group>()
  const seen = new Set<string>()
  const courses = new Set<string>()
  for (const file of files) {
    const at = file.line === undefined ? {} : { line: file.line }
    const course = courseFolderOf(file.path)
    if (course !== null) {
      // One problem per course folder, said where the folder first appears.
      if (!courses.has(pathKey(course))) {
        courses.add(pathKey(course))
        problems.push({ path: course, code: 'course', message: COURSE_REFUSED })
      }
      continue
    }
    const role = classify(file)
    if ('code' in role) {
      problems.push(role)
      continue
    }
    if (file.text === null) {
      problems.push({ path: file.path, ...at, code: 'encoding', message: 'not UTF-8 text' })
      continue
    }
    const path = normalizePath(file.path)
    if (seen.has(pathKey(path))) {
      problems.push({
        path: file.path,
        ...at,
        code: 'duplicate',
        message: 'the package has this path twice',
      })
      continue
    }
    seen.add(pathKey(path))
    const checked: CheckedFile = { ...file, path, role: role.role, inner: role.inner }
    checkFile(checked, (where, message) => {
      problems.push({
        path: file.path,
        ...at,
        ...(where === '' ? {} : { where }),
        code: 'content',
        message,
      })
    })
    const key = pathKey(role.folder)
    const group = groups.get(key) ?? { folder: role.folder, files: [] }
    group.files.push(checked)
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    if (!group.files.some((file) => file.role === 'problem')) {
      problems.push({
        path: `${PROBLEMS_DIR}/${group.folder}`,
        code: 'content',
        message: `a problem needs its ${PROBLEM_FILE}`,
      })
    }
  }
  return { groups: [...groups.values()], problems }
}

// ---- what the vault already holds -------------------------------------------------------------

interface VaultState {
  /** The spelling of the 'problems' folder in the vault, when it exists. */
  root: VaultPath | null
  /** Names directly inside it, by name key → the name as spelled. */
  names: Map<string, string>
  /** Ids written in the notes under problems/: id → keys of the paths that hold it. */
  owners: Map<string, Set<string>>
}

/** The text of a file, or null when it is gone or not UTF-8 text. */
async function readVaultText(fs: VaultFS, path: VaultPath): Promise<string | null> {
  let bytes: Uint8Array
  try {
    bytes = (await fs.readBytes(path)).bytes
  } catch (error) {
    if (isVaultFsError(error) && error.code !== 'unavailable') return null
    throw error
  }
  try {
    return normalizeText(decoder.decode(bytes))
  } catch {
    return null
  }
}

function addOwner(owners: Map<string, Set<string>>, id: string, path: VaultPath): void {
  const set = owners.get(id) ?? new Set<string>()
  set.add(pathKey(path))
  owners.set(id, set)
}

async function readVaultState(fs: VaultFS): Promise<VaultState> {
  const state: VaultState = { root: null, names: new Map(), owners: new Map() }
  for (const entry of await fs.list('')) {
    if (entry.kind === 'dir' && pathKey(entry.path) === PROBLEMS_DIR) state.root = entry.path
  }
  if (state.root === null) return state
  let entries
  try {
    entries = await fs.list(state.root, { recursive: true })
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return state
    throw error
  }
  for (const entry of entries) {
    const parts = entry.path.split('/')
    if (parts.length === 2) state.names.set(pathKey(parts[1] ?? ''), parts[1] ?? '')
    if (entry.kind !== 'file' || !entry.path.toLowerCase().endsWith('.md')) continue
    const text = await readVaultText(fs, entry.path)
    if (text === null) continue
    const id = readFrontmatter(splitFrontmatter(text).frontmatterRaw).id
    if (id !== undefined) addOwner(state.owners, id, entry.path)
  }
  return state
}

// ---- ids ----------------------------------------------------------------------------------------

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/**
 * A 26-character id in the alphabet and shape of a ULID, from the SHA-256 of `seed`: the same
 * package imported to the same place gets the same ids, so importing it again finds it identical.
 */
async function derivedId(seed: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(seed)))
  let out = ''
  let buffer = 0
  let bits = 0
  let index = 0
  // 3 bits first (0-7, as a ULID starts), then 25 groups of 5.
  for (let width = 3; out.length < 26; width = 5) {
    while (bits < width) {
      buffer = ((buffer << 8) | (digest[index++] ?? 0)) & 0xffff
      bits += 8
    }
    out += CROCKFORD.charAt((buffer >> (bits - width)) & ((1 << width) - 1))
    bits -= width
  }
  return out
}

interface IdContext {
  owners: Map<string, Set<string>>
  /** Ids given to files of this import: id → the place it went (path key and field). */
  claimed: Map<string, string>
}

/** Settles the ids of the files of one group, claiming them only when the plan is kept. */
class IdPlanner {
  readonly local = new Map<string, string>()
  readonly changes: IdChange[] = []

  constructor(private readonly context: IdContext) {}

  private claimedElsewhere(id: string, place: string): boolean {
    const claimed = this.local.get(id) ?? this.context.claimed.get(id)
    return claimed !== undefined && claimed !== place
  }

  private ownedElsewhere(id: string, path: VaultPath): boolean {
    const key = pathKey(path)
    return [...(this.context.owners.get(id) ?? [])].some((owner) => owner !== key)
  }

  /**
   * The id to write at `path` in the field `where`: `current` when usable and free, otherwise one
   * derived from `seed` and the place (recorded as a change). Another file of the vault holding
   * the same id at the same path is the same file, not a collision.
   */
  async decide(
    path: VaultPath,
    where: string,
    current: string | undefined,
    seed: string,
  ): Promise<string> {
    const place = `${pathKey(path)}\0${where}`
    let reason: IdChange['reason'] | null = null
    if (current === undefined) reason = 'missing'
    else if (this.claimedElsewhere(current, place)) reason = 'repeated'
    else if (this.ownedElsewhere(current, path)) reason = 'taken'
    if (reason === null && current !== undefined) {
      this.local.set(current, place)
      return current
    }
    let id = ''
    for (
      let attempt = 0;
      id === '' || this.claimedElsewhere(id, place) || this.ownedElsewhere(id, path);
      attempt++
    ) {
      id = await derivedId(`${path}\0${where}\0${seed}\0${String(attempt)}`)
    }
    this.local.set(id, place)
    const change: IdChange = { path, where, to: id, reason: reason ?? 'missing' }
    if (current !== undefined) change.from = current
    this.changes.push(change)
    return id
  }
}

/** Sets top-level frontmatter fields, after the `type` field when new. Throws when it cannot. */
function setFrontmatter(text: string, fields: Record<string, string>): string {
  const { frontmatterRaw, body } = splitFrontmatter(text)
  if (frontmatterRaw === null) throw new Error('no frontmatter')
  const start = frontmatterRaw.indexOf('\n') + 1
  const end = frontmatterRaw.lastIndexOf('---')
  const document = parseDocument(frontmatterRaw.slice(start, end))
  const map = document.contents
  if (!isMap(map) || document.errors.length > 0)
    throw new Error('the frontmatter is not a set of fields')
  // New fields go right after `type`, in the order given, where a reader looks for them.
  let insertAt = map.items.findIndex((pair) => isScalar(pair.key) && pair.key.value === 'type') + 1
  for (const [key, value] of Object.entries(fields)) {
    if (document.has(key)) {
      document.set(key, value)
      continue
    }
    document.set(key, value)
    const added = map.items.pop()
    if (added !== undefined) map.items.splice(insertAt++, 0, added)
  }
  return `---\n${document.toString({ lineWidth: 0 })}---\n${body}`
}

interface PreparedFile {
  file: CheckedFile
  to: VaultPath
  bytes: Uint8Array
}

/** The text a problem.md gets at `to`, with its id settled. */
async function prepareProblem(
  file: CheckedFile,
  to: VaultPath,
  planner: IdPlanner,
): Promise<string> {
  const text = file.text ?? ''
  const facts = readProblemFrontmatter(splitFrontmatter(text).frontmatterRaw)
  const id = await planner.decide(to, 'id', facts.id, text)
  if (id === facts.id) return text
  const result = setFrontmatter(text, { id })
  if (readProblemFrontmatter(splitFrontmatter(result).frontmatterRaw).id !== id) {
    throw new Error('the id could not be written')
  }
  return result
}

/** The files of `group` as they would be written into the folder `dir`, with the id settled. */
async function prepareGroup(
  group: Group,
  dir: VaultPath,
  context: IdContext,
): Promise<{ files: PreparedFile[]; planner: IdPlanner }> {
  const planner = new IdPlanner(context)
  const files: PreparedFile[] = []
  // problem.md first, as the folder's first file (a writer claiming the folder is seen there).
  const ordered = [...group.files].sort(
    (a, b) => Number(b.role === 'problem') - Number(a.role === 'problem'),
  )
  for (const file of ordered) {
    const to = joinPath(dir, file.inner)
    const bytes =
      file.role === 'problem' ? encoder.encode(await prepareProblem(file, to, planner)) : file.bytes
    files.push({ file, to, bytes })
  }
  return { files, planner }
}

// ---- planning -----------------------------------------------------------------------------------

type Existing = 'absent' | 'same' | 'different'

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index])
}

async function compare(fs: VaultFS, path: VaultPath, bytes: Uint8Array): Promise<Existing> {
  try {
    const current = await fs.readBytes(path)
    return sameBytes(current.bytes, bytes) ? 'same' : 'different'
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return 'absent'
    // A folder in the file's place, or a file in a parent's place: something else is there.
    if (isVaultFsError(error, 'exists') || isVaultFsError(error, 'invalid-path')) return 'different'
    throw error
  }
}

interface PlannedFile extends PreparedFile {
  outcome: 'created' | 'skipped' | 'beside'
}

interface PlannedGroup {
  group: Group
  from: VaultPath
  to: VaultPath
  outcome: ImportOutcome
  files: PlannedFile[]
  /** The number the destination name was taken with, to move on after a race. */
  number?: number
  ids: IdChange[]
}

interface Planning {
  fs: VaultFS
  state: VaultState
  context: IdContext
}

function rootDir(planning: Planning): VaultPath {
  return planning.state.root ?? PROBLEMS_DIR
}

function isNameTaken(planning: Planning, name: string): boolean {
  return planning.state.names.has(pathKey(name))
}

/** A group placed whole into a folder that is free now: `folder 2`, `folder 3`… from `number`. */
async function planNewFolder(
  planning: Planning,
  group: Group,
  outcome: 'created' | 'beside',
  from: number,
): Promise<PlannedGroup> {
  let number = from
  let name = numberedName(group.folder, number, '')
  while (isNameTaken(planning, name)) name = numberedName(group.folder, ++number, '')
  const to = joinPath(rootDir(planning), name)
  const prepared = await prepareGroup(group, to, planning.context)
  for (const [id, key] of prepared.planner.local) planning.context.claimed.set(id, key)
  return {
    group,
    from: `${PROBLEMS_DIR}/${group.folder}`,
    to,
    outcome,
    number,
    files: prepared.files.map((file) => ({ ...file, outcome: 'created' })),
    ids: prepared.planner.changes,
  }
}

/** A problem folder: created, skipped when the vault holds exactly its files, or placed beside. */
async function planFolder(planning: Planning, group: Group): Promise<PlannedGroup> {
  const existing = planning.state.names.get(pathKey(group.folder))
  if (existing === undefined) return planNewFolder(planning, group, 'created', 1)
  const dir = joinPath(rootDir(planning), existing)
  const prepared = await prepareGroup(group, dir, planning.context)
  const states = await Promise.all(
    prepared.files.map((file) => compare(planning.fs, file.to, file.bytes)),
  )
  if (!states.every((state) => state === 'same')) {
    return planNewFolder(planning, group, 'beside', 2)
  }
  for (const [id, key] of prepared.planner.local) planning.context.claimed.set(id, key)
  return {
    group,
    from: `${PROBLEMS_DIR}/${group.folder}`,
    to: dir,
    outcome: 'skipped',
    files: prepared.files.map((file) => ({ ...file, outcome: 'skipped' })),
    ids: [],
  }
}

async function plan(
  fs: VaultFS,
  groups: Group[],
): Promise<{ planned: PlannedGroup[]; problems: PackageProblem[]; planning: Planning }> {
  const state = await readVaultState(fs)
  const planning: Planning = { fs, state, context: { owners: state.owners, claimed: new Map() } }
  const planned: PlannedGroup[] = []
  const problems: PackageProblem[] = []
  for (const group of groups) {
    try {
      planned.push(await planFolder(planning, group))
    } catch (error) {
      if (isVaultFsError(error)) throw error
      problems.push({
        path: `${PROBLEMS_DIR}/${group.folder}`,
        code: 'content',
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return { planned, problems, planning }
}

// ---- the public functions ---------------------------------------------------------------------

function report(planned: PlannedGroup): ImportedGroup {
  return {
    kind: 'problem',
    from: planned.from,
    to: planned.to,
    outcome: planned.outcome,
    files: planned.files.map((file) => ({
      from: file.file.path,
      to: file.to,
      outcome: file.outcome,
    })),
  }
}

async function check(
  fs: VaultFS,
  input: PackageInput,
  limits: PackageLimits,
): Promise<
  | { status: 'invalid'; problems: PackageProblem[]; notices: PackageNotice[] }
  | { status: 'ready'; planned: PlannedGroup[]; planning: Planning; notices: PackageNotice[] }
> {
  const read = input.kind === 'zip' ? readZip(input.bytes, limits) : readText(input.text, limits)
  const checked = checkFiles(read.files)
  const notices = read.notices
  const problems = [...read.problems, ...checked.problems]
  if (problems.length > 0) return { status: 'invalid', problems, notices }
  if (checked.groups.length === 0) {
    return {
      status: 'invalid',
      problems: [{ path: '', code: 'format', message: 'the package has no file' }],
      notices,
    }
  }
  const result = await plan(fs, checked.groups)
  if (result.problems.length > 0) return { status: 'invalid', problems: result.problems, notices }
  return { status: 'ready', planned: result.planned, planning: result.planning, notices }
}

/**
 * Reads and checks a package and says what importing it now would do, writing nothing. Bad content
 * of any kind is returned as 'invalid' with a problem per file and field, never thrown; storage
 * errors are thrown.
 */
export async function inspectPackage(
  fs: VaultFS,
  input: PackageInput,
  limits: PackageLimits = PACKAGE_LIMITS,
): Promise<PackageCheck> {
  const checked = await check(fs, input, limits)
  if (checked.status === 'invalid') return checked
  return {
    status: 'ready',
    groups: checked.planned.map(report),
    ids: checked.planned.flatMap((group) => group.ids),
    notices: checked.notices,
  }
}

async function writeNew(
  fs: VaultFS,
  path: VaultPath,
  bytes: Uint8Array,
): Promise<'written' | 'taken'> {
  try {
    await fs.write(path, bytes, { ifUnchanged: null })
    return 'written'
  } catch (error) {
    if (isVaultFsError(error, 'exists')) return 'taken'
    throw error
  }
}

/** A write that failed, with the part of its group already in the vault. */
class WriteFailure extends Error {
  constructor(
    readonly path: VaultPath,
    readonly partial: PlannedGroup,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'WriteFailure'
  }
}

/**
 * Writes a planned group, every file as a creation. A folder claimed by another writer between
 * planning and writing (its first file exists already) moves the group to the next number; any
 * other file found in place is left alone and stops the import, unless it is this very file.
 */
async function writeGroup(planning: Planning, planned: PlannedGroup): Promise<PlannedGroup> {
  let current = planned
  for (let round = 0; round < MAX_NUMBER; round++) {
    const claimsFolder = current.number !== undefined
    const written: PlannedFile[] = []
    let moved = false
    for (const [index, file] of current.files.entries()) {
      if (file.outcome === 'skipped') {
        written.push(file)
        continue
      }
      try {
        if ((await writeNew(planning.fs, file.to, file.bytes)) === 'written') {
          written.push(file)
          continue
        }
        if (claimsFolder && index === 0) {
          const name = basename(current.to)
          planning.state.names.set(pathKey(name), name)
          current = await planNewFolder(
            planning,
            current.group,
            'beside',
            (current.number ?? 1) + 1,
          )
          moved = true
          break
        }
        if ((await compare(planning.fs, file.to, file.bytes)) !== 'same') {
          throw new Error(`"${file.to}" appeared while importing; it was left as it is`)
        }
        written.push({ ...file, outcome: 'skipped' })
      } catch (error) {
        throw new WriteFailure(file.to, { ...current, files: written }, error)
      }
    }
    if (!moved) return { ...current, files: written }
  }
  throw new WriteFailure(planned.to, { ...planned, files: [] }, new Error('no free folder name'))
}

/**
 * Imports a package of problems. Nothing is written unless every file is valid, and a package
 * with a course is refused whole (`course`). A problem folder that does not exist is created; one
 * that exists with exactly these files is skipped; anything else goes beside the existing folder
 * under a numbered name, never into or over it. Ids missing, repeated or taken by another problem
 * of the vault are replaced in the imported copy and reported. Every write is a creation
 * (`ifUnchanged: null`): nothing in the vault is ever overwritten or removed. A storage failure
 * stops the import and is reported with what was written before it.
 */
export async function importPackage(
  fs: VaultFS,
  input: PackageInput,
  limits: PackageLimits = PACKAGE_LIMITS,
): Promise<ImportResult> {
  const checked = await check(fs, input, limits)
  if (checked.status === 'invalid') return checked
  const done: PlannedGroup[] = []
  for (const planned of checked.planned) {
    try {
      done.push(await writeGroup(checked.planning, planned))
    } catch (error) {
      if (!(error instanceof WriteFailure)) throw error
      if (error.partial.files.length > 0) done.push(error.partial)
      return {
        status: 'imported',
        groups: done.map(report),
        ids: done.flatMap((group) => group.ids),
        notices: checked.notices,
        failed: { path: error.path, message: error.message },
      }
    }
  }
  return {
    status: 'imported',
    groups: done.map(report),
    ids: done.flatMap((group) => group.ids),
    notices: checked.notices,
  }
}
