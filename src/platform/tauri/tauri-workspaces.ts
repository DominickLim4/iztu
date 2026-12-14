import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import {
  VaultFsError,
  WorkspacesError,
  isUsableFolder,
  isVaultFsError,
  type KeptVault,
  type PickedVaultFolder,
  type VaultFS,
  type VaultFolder,
  type Workspaces,
} from '@/platform/types'
import { VAULT_FOLDER_ID } from '@/platform/vault-registry'
import { createVault, VAULT_INFO_PATH } from '@/vault/vault'
import type { FolderVaultFS } from './folder-vault'

// The vaults kept on the computer: the folder in use (vault-folder.json) and the other vault
// folders the person keeps (workspaces.json), both in the app's data folder and both written by
// the shell (src-tauri/src/workspaces.rs), which also makes every check: a folder enters the list
// only from the system's dialog in this run of the app, or as the folder in use before a switch.
// The page reaches only the folder in use; switching starts the app again, so the file system
// scope always holds that one folder.

const keptFolderSchema = z.strictObject({
  path: z.string().min(1),
  name: z.string(),
  vaultId: z.string().regex(VAULT_FOLDER_ID).nullable(),
  createdAt: z.string().nullable(),
})

const listingSchema = z.strictObject({
  active: keptFolderSchema.nullable(),
  others: z.array(keptFolderSchema),
})

const failureSchema = z.strictObject({
  kind: z.enum([
    'already-kept',
    'active',
    'not-kept',
    'registry-unreadable',
    'not-found',
    'unusable',
    'io',
  ]),
  folder: z.string().optional(),
  vaultId: z.string().optional(),
})

/** What the platform lends its Workspaces: the folder in use and the handles it makes. */
export interface FolderWorkspacesHost {
  /** The folder in use, as the shell records it; null before the person chose one. */
  current(): Promise<VaultFolder | null>
  /** The vault in the folder in use, as restoreVault opens it; null before one is chosen. */
  openCurrent(): Promise<FolderVaultFS | null>
  /** A handle on a folder picked in the dialog in this run, to write a new vault's vault.json. */
  picked(path: string): FolderVaultFS
  /** The folder behind a handle this platform made; null for any other handle. */
  folderOf(fs: VaultFS): string | null
  /** Stops every handle on the folder in use: the app starts again right after. */
  retireAll(): void
}

/** The shell's refusal as the port's error. */
function toError(error: unknown): Error {
  const failure = failureSchema.safeParse(error)
  if (!failure.success) {
    return new VaultFsError('io', undefined, { detail: String(error), cause: error })
  }
  const { kind, folder, vaultId } = failure.data
  switch (kind) {
    case 'already-kept':
    case 'active':
    case 'not-kept':
    case 'registry-unreadable':
      return new WorkspacesError(kind, {
        ...(folder === undefined ? {} : { folder }),
        ...(vaultId === undefined ? {} : { vaultId }),
      })
    case 'not-found':
      return new VaultFsError('not-found', undefined, { detail: 'the vault folder is not there' })
    case 'unusable':
      return new VaultFsError('unavailable', undefined, {
        detail: 'not a vault folder picked in this run of the app',
      })
    case 'io':
      return new VaultFsError('io', undefined, { detail: "the app's data folder" })
  }
}

async function call<T>(
  schema: z.ZodType<T>,
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  let answer: unknown
  try {
    answer = await invoke(command, args)
  } catch (error) {
    throw toError(error)
  }
  return schema.parse(answer)
}

function kept(folder: z.infer<typeof keptFolderSchema>, active: boolean): KeptVault {
  return {
    id: folder.path,
    vaultId: folder.vaultId,
    createdAt: folder.createdAt,
    active,
    folderName: folder.name,
  }
}

function unreachable(detail: string): VaultFsError {
  return new VaultFsError('unavailable', undefined, { detail })
}

/** Takes away the vault.json a refused keepFolder wrote into an empty folder. */
async function undoNewVault(fs: VaultFS): Promise<void> {
  const left = await fs.list('.studydom', { recursive: true })
  const onlyOurs = left.length === 1 && left[0]?.path === VAULT_INFO_PATH
  await fs.remove(onlyOurs ? '.studydom' : VAULT_INFO_PATH)
}

export function createFolderWorkspaces(host: FolderWorkspacesHost): Workspaces {
  return {
    kind: 'folders',

    async list() {
      const listing = await call(listingSchema, 'workspaces_list')
      const active = listing.active === null ? [] : [kept(listing.active, true)]
      return [...active, ...listing.others.map((folder) => kept(folder, false))]
    },

    async active() {
      const folder = await host.current()
      if (folder === null) throw unreachable('no vault folder chosen yet')
      return folder.path
    },

    folderOf: (fs) => host.folderOf(fs),

    async open(id) {
      if ((await host.current())?.path !== id) {
        throw unreachable('only the vault folder in use is reachable; switch to this one first')
      }
      let fs: FolderVaultFS | null
      try {
        fs = await host.openCurrent()
      } catch (error) {
        if (isVaultFsError(error, 'not-found')) throw unreachable('the vault folder is not there')
        throw error
      }
      if (fs?.root !== id) throw unreachable('the vault folder in use changed')
      return fs
    },

    create: () =>
      Promise.reject(unreachable('on the computer a new vault is a folder the person picks')),

    async keepFolder(folder: PickedVaultFolder) {
      if (!isUsableFolder(folder.contents)) {
        throw new VaultFsError('exists', undefined, { detail: 'the folder cannot hold a vault' })
      }
      if (folder.contents === 'vault') {
        return kept(await call(keptFolderSchema, 'workspaces_keep', { path: folder.path }), false)
      }
      // A list that does not read well refuses before anything is written into the folder.
      await call(listingSchema, 'workspaces_list')
      const fs = host.picked(folder.path)
      try {
        // Never over a vault.json that appeared meanwhile ('exists'): then nothing is undone.
        await createVault(fs)
        try {
          return kept(await call(keptFolderSchema, 'workspaces_keep', { path: folder.path }), false)
        } catch (error) {
          await undoNewVault(fs).catch(() => undefined)
          throw error
        }
      } finally {
        fs.retire()
      }
    },

    stageNew: () =>
      Promise.reject(
        unreachable(
          'on the computer a vault is imported into a folder the person picks (VaultFolders.stage)',
        ),
      ),

    async switchTo(id) {
      const changed = await call(z.boolean(), 'workspaces_switch', { path: id })
      if (!changed) return
      host.retireAll()
      // The folder used before leaves the file system scope only when the app starts again.
      await invoke('app_restart')
    },

    async forget(id) {
      await call(z.null(), 'workspaces_forget', { path: id })
    },
  }
}
