// The messages between the OPFS measure (diagnostics.ts) and its worker: the synchronous access
// handle exists only in a dedicated worker.

export interface SyncProbeRequest {
  /** A folder at the root of the origin private file system, the diagnostics' own. */
  folder: string
  file: string
  bytes: number
}

export type SyncProbeReply = { ok: true; ms: number } | { ok: false; error: string }
