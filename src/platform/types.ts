/** Relative to the vault root, '/' separated, NFC, no leading '/'. '' is the root. */
export type VaultPath = string

/** `mtime` is in milliseconds since the epoch. */
export interface Stat {
  size: number
  mtime: number
}

export interface Entry extends Stat {
  path: VaultPath
  kind: 'file' | 'dir'
}

/** 'read-only': the path holds content mounted from elsewhere (a class's), which is never written. */
export type VaultFsErrorCode =
  'not-found' | 'exists' | 'changed' | 'invalid-path' | 'unavailable' | 'quota' | 'io' | 'read-only'

export class VaultFsError extends Error {
  code: VaultFsErrorCode
  path?: VaultPath

  constructor(
    code: VaultFsErrorCode,
    path?: VaultPath,
    options?: { detail?: string; cause?: unknown },
  ) {
    const where = path === undefined ? '' : ` (${path === '' ? '<root>' : path})`
    const detail = options?.detail === undefined ? '' : `: ${options.detail}`
    super(`${code}${where}${detail}`, options?.cause === undefined ? {} : { cause: options.cause })
    this.name = 'VaultFsError'
    this.code = code
    if (path !== undefined) this.path = path
  }
}

export function isVaultFsError(error: unknown, code?: VaultFsErrorCode): error is VaultFsError {
  return error instanceof VaultFsError && (code === undefined || error.code === code)
}

export interface WriteOptions {
  /**
   * Stat: write only if the file on disk still has this stat. null: write only if it does not exist. Absent: unconditional.
   * Pass the stat that came with the content (readText, readBytes) or that write returned: a stat
   * from list or stat can describe a write still in progress elsewhere, so it only tells whether to read.
   */
  ifUnchanged?: Stat | null
}

export interface VaultFS {
  list(dir: VaultPath, opts?: { recursive?: boolean }): Promise<Entry[]>
  stat(path: VaultPath): Promise<Stat | null>
  readText(path: VaultPath): Promise<{ text: string; stat: Stat }>
  readBytes(path: VaultPath): Promise<{ bytes: Uint8Array; stat: Stat }>
  /** Creates missing parent directories. */
  write(path: VaultPath, data: string | Uint8Array, opts?: WriteOptions): Promise<Stat>
  /** Throws 'exists' if the destination exists. */
  rename(from: VaultPath, to: VaultPath): Promise<void>
  /** File or directory, recursive. */
  remove(path: VaultPath): Promise<void>
  /**
   * Reports changed paths: changes made through this handle, through other handles to the same
   * vault and, on the web, in other tabs. A directory path stands for its whole subtree, so ['']
   * means the whole vault changed (for example, it was replaced by an import).
   */
  watch(onChange: (paths: VaultPath[]) => void): () => void
}

export interface LocalStore {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}

export interface StagedVault {
  fs: VaultFS
  commit(): Promise<void>
  discard(): Promise<void>
}

/**
 * Why a change to the vaults kept on this device was refused. Nothing changed when it is thrown.
 * - 'already-kept': a vault with the same vaultId (the one in its vault.json) is already kept
 *   here; `folder` names it. Two folders with one vaultId would share what the device keeps by
 *   vaultId (index cache, recent files, recovery drafts), so a second copy is never added.
 * - 'active': the active vault cannot be forgotten.
 * - 'not-kept': no vault kept here has that folder.
 * - 'registry-unreadable': the registry of the vaults kept does not read well (a later version's,
 *   or damaged), so nothing is written over it.
 */
export type WorkspacesRefusal = 'already-kept' | 'active' | 'not-kept' | 'registry-unreadable'

export class WorkspacesError extends Error {
  readonly code: WorkspacesRefusal
  /** The vault folder the refusal is about. */
  readonly folder: string | undefined
  /** The vaultId that is already kept ('already-kept'). */
  readonly vaultId: string | undefined

  constructor(code: WorkspacesRefusal, details: { folder?: string; vaultId?: string } = {}) {
    super(`${code}${details.folder === undefined ? '' : ` (${details.folder})`}`)
    this.name = 'WorkspacesError'
    this.code = code
    this.folder = details.folder
    this.vaultId = details.vaultId
  }
}

export function isWorkspacesError(
  error: unknown,
  code?: WorkspacesRefusal,
): error is WorkspacesError {
  return error instanceof WorkspacesError && (code === undefined || error.code === code)
}

/** A vault kept on this device, as `Workspaces.list()` describes it. */
export interface KeptVault {
  /**
   * Its folder: stable for as long as the vault is kept, and how the other operations name it.
   * Browser: an opaque id. Computer: the folder's full path, which the person recognizes.
   */
  readonly id: string
  /**
   * The vaultId in its vault.json; null when it has none yet or it does not read well (on a
   * computer, also while its folder is not there: moved, or the Drive not running yet).
   */
  readonly vaultId: string | null
  /** When it was created, from its vault.json; null as for vaultId. */
  readonly createdAt: string | null
  /** Whether it is the vault this device opens (the active one). */
  readonly active: boolean
  /** Computer: the folder's own name, as the system shows it. Browser: absent (no folder to name). */
  readonly folderName?: string
}

/**
 * The vaults kept on this device, one active: the one the app opens. The others are kept as they
 * are until the person switches to one or forgets it.
 *
 * Two kinds (`kind`):
 * - 'storage' (browser): the platform keeps each vault in a folder of its own storage. Switching
 *   is one step for every tab: each tab's vault is told [''] (as when it is replaced) and opens
 *   again, now on the new active vault; a write that tab had started either finishes in the vault
 *   it was made for or fails with VaultFsError('unavailable'), never landing in another vault.
 * - 'folders' (computer): each vault is an ordinary folder of the computer the person picked in
 *   the system's dialog, maybe inside Google Drive. The app reaches only the active folder; the
 *   others are a list it remembers (they are reached again once switched to, after the app starts
 *   again). A new vault is a folder the person picks (`keepFolder`), not one the app makes up
 *   (`create` and `stageNew` reject), and forgetting only takes a folder off the list.
 *
 * Refusals are WorkspacesError (nothing changed); storage failures are VaultFsError.
 */
export interface Workspaces {
  readonly kind: 'storage' | 'folders'
  /**
   * The vaults kept, the active one included. Browser: in the order they were registered.
   * Computer: the active one first, then the others in the order they were kept.
   */
  list(): Promise<KeptVault[]>
  /**
   * The folder of the active vault: the one a tab opening now opens. Computer: rejects
   * VaultFsError('unavailable') before the person chose a vault folder.
   */
  active(): Promise<string>
  /**
   * The folder behind a vault handle this platform made (restoreVault, open, a staged vault):
   * the vault a tab has open, which may no longer be the active one. null for any other handle.
   */
  folderOf(fs: VaultFS): string | null
  /**
   * The vault in folder `id`, opened as it is: without following the active pointer and without
   * collecting anything. Writes go through only while it is the active vault (else
   * VaultFsError('unavailable')). Rejects VaultFsError('unavailable') when there is no such folder,
   * and never opens another one instead. Computer: only the active folder opens; any other
   * rejects VaultFsError('unavailable'), since the app cannot reach it before switching to it.
   */
  open(id: string): Promise<VaultFS>
  /**
   * A new vault (its vault.json written, nothing else), kept and not active. Computer: rejects
   * VaultFsError('unavailable'); a new vault there is an empty folder the person picks
   * (`keepFolder`).
   */
  create(): Promise<KeptVault>
  /**
   * Computer: keeps a folder picked in the system's dialog (`VaultFolders.pick`), not active: an
   * empty folder becomes a new vault (its vault.json written, nothing else), as `create` makes one
   * in a browser; a folder holding a vault is kept as it is. Refused: a folder that cannot hold a
   * vault (VaultFsError('exists'), nothing written), one not picked in the dialog in this run of
   * the app (VaultFsError('unavailable')), one that is not there (VaultFsError('not-found')), and
   * WorkspacesError('already-kept') for the active folder, a folder kept already, or a folder of a
   * vault (vaultId) kept already. An empty folder refused after its vault.json was written is left
   * empty again. Browser: rejects VaultFsError('unavailable').
   */
  keepFolder(folder: PickedVaultFolder): Promise<KeptVault>
  /**
   * An empty folder to build a vault in (an import as a new vault). Its commit() keeps it and
   * makes it the active vault, keeping the one active before. A vault whose vaultId is already
   * kept is refused with WorkspacesError('already-kept'), and its folder is removed then and there.
   * If the commit fails after keeping it but before switching to it, the vault stays kept (and
   * discard() leaves it): nothing kept is ever removed by a failure. Computer: rejects
   * VaultFsError('unavailable'); an import into a picked empty folder goes through
   * `VaultFolders.stage`, whose commit keeps the folder used before on this list.
   */
  stageNew(): Promise<StagedVault>
  /**
   * Makes the kept vault `id` the active one and tells every tab; nothing if it already is.
   * Computer: writes the folder in use and then starts the app again (only the active folder may
   * be reached), so save what is pending first; the folder active before stays on the list. A
   * folder whose vault (vaultId) is now the active one's or another kept folder's is refused with
   * WorkspacesError('already-kept'); a folder not there now rejects VaultFsError('not-found'), one
   * that no longer holds a vault VaultFsError('unavailable'). If the folder in use cannot be
   * written, nothing changed and the app does not start again.
   */
  switchTo(id: string): Promise<void>
  /**
   * Browser: removes the kept vault `id` and its folder for good. Refuses the active vault.
   * Resolves when it is already gone. The caller asks the person first: nothing here can bring it
   * back. Computer: only takes the folder off the list; the folder and everything in it stay on
   * the computer, and it can be kept again later. Refuses the active folder; resolves when the
   * folder is not on the list (forgotten before).
   */
  forget(id: string): Promise<void>
}

/**
 * A small device-local store of text not saved to the vault yet: what was typed a moment before
 * the page closed. Synchronous, so it can be written while the page goes away. Never inside the
 * vault. Each page (browser tab) owns its entries; when a page is gone (closed, reloaded,
 * crashed) its entries stay on the device until another page adopts them.
 */
export interface RecoveryStore {
  /** The keys of this page's entries. */
  keys(): string[]
  get(key: string): string | null
  /**
   * Throws VaultFsError('quota') when the device refuses the space and
   * VaultFsError('unavailable') when there is no such storage; nothing else is lost when it does.
   */
  set(key: string, value: string): void
  remove(key: string): void
  /**
   * Moves the entries of pages that are gone under this page and returns their keys here. Entries
   * of pages still open are left alone. An entry whose key this page already uses gets a new key.
   */
  adoptOrphans(): Promise<string[]>
}

/**
 * What the app may do with a chosen folder right now. 'prompt': the browser must ask the person
 * first (only in answer to a click). 'missing': the folder was moved or deleted.
 */
export type FolderAccess = 'granted' | 'prompt' | 'denied' | 'missing'

/**
 * A real folder on the person's computer, chosen by them, where the app keeps copies of the
 * vault. Only files right inside it are reached, by name; never a folder, never deeper. Errors are
 * VaultFsError: 'quota' (the disk is full), 'not-found' (the folder or file is gone),
 * 'unavailable' (no permission), 'invalid-path' (not a plain file name), 'io' (anything else).
 */
export interface BackupFolder {
  /** The folder's own name, as the person sees it; never a full path. */
  readonly name: string
  /** Never asks the person. */
  access(): Promise<FolderAccess>
  /** May ask the person: call it only in answer to their click. */
  requestAccess(): Promise<FolderAccess>
  /** The names of the files right inside the folder (folders left out). */
  fileNames(): Promise<string[]>
  /**
   * Writes all of `bytes` under a temporary name, then gives the file `name`, replacing a file of
   * that name. A failure never leaves a partial file under `name` and leaves a file that was there
   * as it was; a folder named `name` is refused and never removed.
   */
  writeFile(name: string, bytes: Uint8Array): Promise<void>
  /** Removes the file `name`; refuses a folder. */
  removeFile(name: string): Promise<void>
}

/** The folders chosen for copies on this device, one per vault; device state, never in the vault. */
export interface BackupFolders {
  /** Opens the system's folder picker (only in answer to a click); null when the person cancels. */
  pick(): Promise<BackupFolder | null>
  load(vaultId: string): Promise<BackupFolder | null>
  remember(vaultId: string, folder: BackupFolder): Promise<void>
  forget(vaultId: string): Promise<void>
  /**
   * Runs `task` unless a copy of this vault is already running in this page or another tab of
   * this device; resolves whether it ran.
   */
  exclusive(vaultId: string, task: () => Promise<void>): Promise<boolean>
}

/**
 * What a folder picked for the vault holds: 'empty' (the files the systems keep in folders by
 * themselves do not count) or 'vault'. Refused: 'other' (files that are not a vault), 'drive' (a
 * whole drive, such as a pen drive's), 'system' (the person's home folder itself, or a folder of
 * the system), 'unusable' (a link or junction to another folder, or a folder the app cannot read).
 */
export type VaultFolderContents = 'empty' | 'vault' | 'other' | 'drive' | 'system' | 'unusable'

/** Whether a vault can live in a folder holding `contents`. */
export function isUsableFolder(contents: VaultFolderContents): boolean {
  return contents === 'empty' || contents === 'vault'
}

/** A folder of the computer, as the person sees it. */
export interface VaultFolder {
  /** The full path, for the person to recognize; never parsed by the app. */
  readonly path: string
  readonly name: string
}

export interface PickedVaultFolder extends VaultFolder {
  readonly contents: VaultFolderContents
}

/**
 * On a computer (desktop) the vault is an ordinary folder the person chooses, which can sit
 * inside a synced folder such as Google Drive's. Device state; the choice never enters the vault.
 */
export interface VaultFolders {
  /** The computer's system, named when it refuses a folder. */
  readonly system: DesktopSystem
  /** The folder in use on this computer; null before one is chosen. */
  current(): Promise<VaultFolder | null>
  /** The system's folder dialog (only in answer to a click); null when the person cancels. */
  pick(): Promise<PickedVaultFolder | null>
  /**
   * A picked folder ('empty' or 'vault') as a staged vault: write into it, then commit() makes it
   * this computer's vault folder. The folder used before is retired and left exactly as it is,
   * and stays on the list of `Workspaces` when it holds another vault (a folder on that list
   * holding the picked folder's vault leaves the list: the vault was moved or copied); nothing in
   * any folder is ever deleted by commit() or discard().
   */
  stage(folder: PickedVaultFolder): Promise<StagedVault>
}

/** A newer version of the installed app, found by `AppUpdates.check()`. */
export interface AppUpdate {
  version: string
  /**
   * Downloads it, checks its signature against the app's own key and installs it. Rejects when
   * the download, the signature or the installer fails: then nothing changed and the version still
   * waits. Windows: the installer closes the app and opens it again in the new version, so on
   * success this never resolves. macOS: resolves once the new version is in place, which opens at
   * the next start of the app, or now through `restart()`.
   */
  install(): Promise<void>
  /** Opens the app again, in the version `install()` put in place (macOS; Windows: nothing). */
  restart(): Promise<void>
}

/** Updates of the app installed on the computer (desktop), from its published releases. */
export interface AppUpdates {
  /** The newer version published, or null when this one is the latest; rejects when it cannot tell. */
  check(): Promise<AppUpdate | null>
}

/** The system of the computer the app is installed on. */
export type DesktopSystem = 'windows' | 'macos'

/** The app's commands the system's menu bar offers (macOS). */
export type ShellMenuCommand =
  | 'settings'
  | 'new-note'
  | 'palette'
  | 'check-update'
  | 'shortcuts'
  /** ⌘W / Ctrl+W: close the active tab, or the window when there is none. */
  | 'close-tab'

/**
 * Where the installed app runs from. 'installed': a place an update can replace it in.
 * 'disk-image': straight from the disk image it came in, which is read-only. 'translocated': macOS
 * runs a copy downloaded from the internet from a hidden read-only place, until the person moves
 * it to Aplicativos.
 */
export type AppLocation = 'installed' | 'disk-image' | 'translocated'

/** The window and the system around the page of the app installed on a computer. */
export interface DesktopShell {
  readonly system: DesktopSystem
  /**
   * The page draws the window's title bar: the system's window buttons sit over the left end of
   * its top bar, and `buttonsWidth` px there are theirs (macOS). null: the system draws a title
   * bar of its own above the page (Windows).
   */
  readonly titleBar: { readonly buttonsWidth: number } | null
  /** Calls back when the window enters or leaves full screen, where the buttons leave the bar. */
  onFullScreen(listener: (fullScreen: boolean) => void): () => void
  /**
   * Makes `element` the title bar: dragging it moves the window, and a double click does what the
   * system's settings say (zoom, by default). Controls inside it keep their own clicks.
   */
  dragRegion(element: HTMLElement): () => void
  /**
   * The commands the person chooses in the system's menu bar (macOS). Windows has no menu bar:
   * there Ctrl+W pressed in the page comes as 'close-tab', taken from the page (a browser keeps that
   * key for itself, so only the installed app offers it).
   */
  onMenuCommand(listener: (command: ShellMenuCommand) => void): () => void
  /**
   * Closes the window as its close button does: the page is asked to save first (onQuit), and the
   * app, which has one window, quits once it is saved.
   */
  closeWindow(): void
  /**
   * Asked before the app quits (the person quits, closes its window, or the computer shuts down
   * or logs out; on Windows, closing the window): resolves whether it may quit now. One handler at a time; with none, or if it
   * never answers, the app quits.
   */
  onQuit(handler: () => Promise<boolean>): () => void
  /**
   * Whether YouTube's embedded player plays in this window. On a Mac it does not: the window's
   * page is not served over http(s), and the player refuses such a page (its error 153).
   */
  readonly youtubePlays: boolean
  /** Where the app runs from. */
  location(): Promise<AppLocation>
  /** The color the window shows before the page paints (the theme's frame), kept for next time. */
  setBackground(color: string): void
  /**
   * Opens a web address (http or https) in the person's browser. The app's window itself never
   * leaves the app: on a Mac it cannot tell its own navigation from a frame's and loads neither.
   */
  openInBrowser(url: string): void
}

export interface Platform {
  kind: 'web' | 'memory' | 'desktop'
  /** Device state; never stored inside the vault. */
  local: LocalStore
  /** Copies into a folder of the computer; null where the browser cannot write to one. */
  backupFolders: BackupFolders | null
  /** The vault as a folder the person chooses (desktop); null where the platform keeps it. */
  vaultFolders: VaultFolders | null
  /** New versions of the installed app (desktop); null where the app updates otherwise (web). */
  updates: AppUpdates | null
  /** The window and system of the installed app (desktop); null in a browser. */
  desktop: DesktopShell | null
  /**
   * Web: always the vault kept in this browser. It lists that vault in the registry of the vaults
   * kept (platform/vault-registry) and removes only vault folders the registry does not list, and
   * none when the registry does not read well. Desktop: the vault in the folder in use; null
   * before one is chosen; VaultFsError('not-found') when that folder cannot be found.
   */
  restoreVault(): Promise<VaultFS | null>
  /**
   * An empty area to build a new vault in; commit() switches the active vault at once and deletes
   * the old one (taking it out of the registry and listing the new one first, on the web). On the
   * web, a vault whose vaultId another kept vault already has is refused with
   * WorkspacesError('already-kept'), and its folder is removed then and there.
   */
  stageVault(): Promise<StagedVault>
  /** Several vaults kept side by side: in the browser's storage, or as folders of the computer. */
  workspaces: Workspaces | null
  /** This page's recovery store for the vault `vaultId`; device state, never in the vault. */
  recovery(vaultId: string): RecoveryStore
  storage: {
    persisted(): Promise<boolean>
    requestPersist(): Promise<boolean>
    estimate(): Promise<{ usage: number; quota: number } | null>
  }
}

/**
 * The measures of Configurações › Sobre › "Diagnóstico do aparelho", in the order they run: what
 * this browser offers the app (storage, cryptography, installation), for the plans that only a
 * real device answers. Nothing leaves the device and nothing touches the vault.
 */
export const DIAGNOSTIC_IDS = [
  'env',
  'storage.persisted',
  'storage.persist',
  'storage.estimate',
  'opfs',
  'idb',
  'crypto.primitives',
  'crypto.key-kept',
  'pbkdf2',
  'argon2',
  'sw',
] as const

export type DiagnosticId = (typeof DIAGNOSTIC_IDS)[number]

/** One fact a measure found: a number (bytes, milliseconds), a yes or no, a text, or unknown. */
export type DiagnosticValue = string | number | boolean | null

/** The facts of a measure, by name, in the order it found them. */
export type DiagnosticFacts = Readonly<Record<string, DiagnosticValue>>

/**
 * What one measure found. `ok: false` carries the error, described (name and message), and the
 * facts found before it. `ms`: how long the measure took, deadline included.
 */
export type DiagnosticResult =
  | {
      readonly id: DiagnosticId
      readonly ok: true
      readonly value: DiagnosticFacts
      readonly ms: number
    }
  | {
      readonly id: DiagnosticId
      readonly ok: false
      readonly error: string
      readonly value: DiagnosticFacts
      readonly ms: number
    }

/**
 * The costs of turning a password into a key with Argon2id (version 0x13): `m` KiB of memory, `t`
 * passes over it, `p` lanes, and a key of `length` bytes. The account (B5) keeps these, with the
 * salt, in its envelope; the derivation itself is the platform's (src/platform/web/argon2.ts).
 */
export interface PasswordKeyParams {
  readonly salt: Uint8Array
  readonly m: number
  readonly t: number
  readonly p: number
  readonly length: number
}

/** The device's measures. Nothing here ever rejects: every failure comes back described. */
export interface DeviceDiagnostics {
  /** Runs one measure, within its own deadline. */
  run(id: DiagnosticId): Promise<DiagnosticResult>
  /** Removes what the measures keep on the device: the test key's database and the test folder. */
  clear(): Promise<{ ok: true } | { ok: false; error: string }>
}
