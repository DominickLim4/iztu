import type { ProbeResult } from '@/plugins'
import type { LocalStore } from '@/platform/types'
import { PROBE_KEY } from './ids'

// The isolation self-test on this device (plan decision 2), as the device keeps it: run before the
// first plugin runs here and again with each version of the app. While the last one, in this
// version, did not pass, no plugin runs on this device; the check that failed is the reason shown.

export interface ProbeFailure {
  id: string
  label: string
  detail: string
}

export interface ProbeRecord {
  /** The app's version it ran in: another version runs it again. */
  version: string
  passed: boolean
  /** ISO 8601. */
  at: string
  checks: number
  failed: ProbeFailure[]
}

function readFailure(value: unknown): ProbeFailure | null {
  if (typeof value !== 'object' || value === null) return null
  const { id, label, detail } = value as Record<string, unknown>
  return typeof id === 'string' && typeof label === 'string' && typeof detail === 'string'
    ? { id, label, detail }
    : null
}

/** The last self-test kept on the device, or null (never ran, or does not read well). */
export async function readProbeRecord(local: LocalStore): Promise<ProbeRecord | null> {
  const value = await local.get<unknown>(PROBE_KEY)
  if (typeof value !== 'object' || value === null) return null
  const { version, passed, at, checks, failed } = value as Record<string, unknown>
  if (
    typeof version !== 'string' ||
    typeof passed !== 'boolean' ||
    typeof at !== 'string' ||
    typeof checks !== 'number' ||
    !Array.isArray(failed)
  ) {
    return null
  }
  const failures = failed.map(readFailure)
  if (failures.some((failure) => failure === null)) return null
  // A record that says it passed with failures listed is not one the app wrote.
  if (passed && failures.length > 0) return null
  return { version, passed, at, checks, failed: failures as ProbeFailure[] }
}

/** Runs the self-test and keeps what it found; a probe that throws counts as failed. */
export async function runSelfTest(
  local: LocalStore,
  probe: () => Promise<ProbeResult>,
  version: string,
  now: () => Date = () => new Date(),
): Promise<ProbeRecord> {
  let result: ProbeResult
  try {
    result = await probe()
  } catch (error) {
    result = {
      passed: false,
      checks: [],
      failed: [
        {
          id: 'start',
          label: 'O autoteste roda',
          passed: false,
          detail: error instanceof Error ? error.message : 'falhou',
        },
      ],
    }
  }
  const record: ProbeRecord = {
    version,
    passed: result.passed && result.failed.length === 0,
    at: now().toISOString(),
    checks: result.checks.length,
    failed: result.failed.map(({ id, label, detail }) => ({ id, label, detail })),
  }
  await local.set(PROBE_KEY, record).catch(() => undefined)
  return record
}
