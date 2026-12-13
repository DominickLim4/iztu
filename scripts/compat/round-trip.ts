// The round trip between versions, layer B (layer A is src/vault/compat.test.ts: a vault written
// by a released version opens in the current code). Here the other way: the current code uses a
// copy of the example vault of the release (new-writer.test.ts), and the release's own code, in a
// temporary worktree of its tag, reads what came out (old-reader.test.ts, copied there with
// round-trip-counts.ts, since the tag does not have them). It is what a person sees who goes back
// to the older version, or keeps it on a second device, after using the newer one.
//
//   npm run compat:round-trip
//
// Needs the tag in the local repository (in a shallow clone: git fetch origin tag v0.30.0) and
// runs `npm ci` in the tag's worktree (the npm cache serves it; no other network). Everything is
// made in one temporary folder, removed with the worktree at the end, also when a step fails or the
// run is interrupted. Exit code 0 only when both halves ran every test and every test passed.

import { spawn, type ChildProcess } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** The released version whose code reads the vault, and whose example vault is used. */
const TAG = 'v0.30.0'
const ROOT = join(import.meta.dirname, '..', '..')
const HERE = join('scripts', 'compat')
/** What the old reader needs, copied into the tag's worktree. */
const OLD_FILES = ['old-reader.test.ts', 'round-trip-counts.ts']

/**
 * npm with `args`: the npm that runs this script (`npm run compat:round-trip`) by this Node, so no
 * shell is needed on Windows either; `npm` from the PATH when the script is run by itself with
 * `node` (on Windows, run it through npm).
 */
function npm(args: string[]): [string, string[]] {
  const cli = process.env['npm_execpath']
  return cli === undefined || cli === '' ? ['npm', args] : [process.execPath, [cli, ...args]]
}

/** The step running now, which an interruption ends. */
let running: ChildProcess | null = null
/** The signal the run was interrupted by: no step starts after it. */
let interruption: NodeJS.Signals | null = null

function run(
  command: string,
  args: string[],
  options: { cwd: string; env?: NodeJS.ProcessEnv },
): Promise<void> {
  console.log(`\n$ ${[command, ...args].join(' ')}   (in ${options.cwd})`)
  return new Promise((resolve, reject) => {
    if (interruption !== null) {
      reject(new Error(`interrupted by ${interruption}`))
      return
    }
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: 'inherit',
    })
    running = child
    child.on('error', reject)
    child.on('exit', (code, signal) => {
      running = null
      if (code === 0) resolve()
      else
        reject(
          new Error(`${command} ${args.join(' ')} ended with ${signal ?? `code ${String(code)}`}`),
        )
    })
  })
}

/** The output of a command that must succeed (git's, here), trimmed. */
function output(command: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
    let text = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => (text += chunk))
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve(text.trim())
      else reject(new Error(`${command} ${args.join(' ')} ended with code ${String(code)}`))
    })
  })
}

interface VitestReport {
  numTotalTests: number
  numPassedTests: number
  success: boolean
}

/**
 * Runs one test file with Vitest in `cwd` and checks its JSON report: a file the run skipped
 * (its variable not set, or no file matched) is a failure, not a pass.
 */
async function vitest(cwd: string, file: string, env: NodeJS.ProcessEnv, report: string) {
  // Vitest's own entry, run by this Node: no shell, the same on every system.
  await run(
    process.execPath,
    [
      join(cwd, 'node_modules', 'vitest', 'vitest.mjs'),
      'run',
      '--project',
      'unit',
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${report}`,
      file,
    ],
    { cwd, env: { ...process.env, ...env } },
  )
  const result = JSON.parse(await readFile(report, 'utf8')) as VitestReport
  if (
    !result.success ||
    result.numTotalTests === 0 ||
    result.numPassedTests !== result.numTotalTests
  ) {
    throw new Error(
      `${file}: ${String(result.numPassedTests)} of ${String(result.numTotalTests)} tests passed`,
    )
  }
  console.log(
    `${file}: ${String(result.numPassedTests)} of ${String(result.numTotalTests)} tests passed`,
  )
}

const started = Date.now()
const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`
let work: string | null = null
let worktree: string | null = null
let failed = false
// Interrupted (Ctrl+C, a cancelled CI job): the running step is ended with the same signal, no
// other starts, and the cleanup below still runs.
const interrupted = (signal: NodeJS.Signals) => {
  failed = true
  interruption = signal
  running?.kill(signal)
}
process.on('SIGINT', interrupted)
process.on('SIGTERM', interrupted)

try {
  const commit = await output(
    'git',
    ['rev-parse', '--verify', '--quiet', `${TAG}^{commit}`],
    ROOT,
  ).catch(() => {
    throw new Error(`the tag ${TAG} is not in this repository (git fetch origin tag ${TAG})`)
  })
  work = await mkdtemp(join(tmpdir(), 'iztu-round-trip-'))
  const vault = join(work, 'vault')
  await mkdir(vault)

  console.log(`\n== The current code uses a copy of the example vault of ${TAG} (${seconds()})`)
  await vitest(
    ROOT,
    `${HERE}/new-writer.test.ts`,
    { STUDY_DOM_ROUND_TRIP_NEW: vault },
    join(work, 'new.json'),
  )
  await stat(join(vault, 'manifest.json'))

  console.log(`\n== ${TAG} (${commit.slice(0, 7)}) in a worktree of its own (${seconds()})`)
  worktree = join(work, TAG)
  await run('git', ['worktree', 'add', '--detach', worktree, commit], { cwd: ROOT })
  await run(...npm(['ci', '--no-audit', '--no-fund']), { cwd: worktree })
  await mkdir(join(worktree, HERE), { recursive: true })
  for (const file of OLD_FILES) {
    await copyFile(join(ROOT, HERE, file), join(worktree, HERE, file))
  }

  console.log(`\n== ${TAG} reads the vault (${seconds()})`)
  await vitest(
    worktree,
    `${HERE}/old-reader.test.ts`,
    { STUDY_DOM_ROUND_TRIP_OLD: vault },
    join(work, 'old.json'),
  )
} catch (error) {
  failed = true
  console.error(`\nround trip: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  // The cleanup runs also after an interruption (a second one still ends its step).
  interruption = null
  if (worktree !== null) {
    await run('git', ['worktree', 'remove', '--force', worktree], { cwd: ROOT }).catch(
      (error: unknown) => {
        console.error(`could not remove the worktree: ${String(error)}`)
      },
    )
  }
  if (work !== null) await rm(work, { recursive: true, force: true })
  // Forgets the worktree also when removing it failed and its folder went with the rest.
  await run('git', ['worktree', 'prune'], { cwd: ROOT }).catch(() => undefined)
}

console.log(
  failed
    ? `\nround trip with ${TAG}: FAILED (${seconds()})`
    : `\nround trip with ${TAG}: passed (${seconds()})`,
)
process.exitCode = failed ? 1 : 0
