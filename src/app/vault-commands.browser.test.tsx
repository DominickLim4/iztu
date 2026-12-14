import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { getCommands } from '@/kernel'
import { createMemoryPlatform, createMemoryVaultFolders } from '@/platform/memory/memory'
import { SessionProvider, createSession, type Session } from '@/session'
import { createVault } from '@/vault'
import { AnnouncerProvider } from './shell/Announcer'
import { useVaultCommands } from './vault-commands'

// The vaults kept, from the command palette: in the browser, "Novo cofre…" and one "Abrir o cofre
// …" per other vault; on a computer, one "Abrir o cofre …" per other kept folder, and no "Novo
// cofre…" (a new vault there is a folder picked in the system's dialog, in Configurações › Dados).

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

const now = new Date('2026-12-13T10:00:00Z')

function Commands() {
  useVaultCommands()
  return null
}

function mount(session: Session, storage: ReturnType<typeof createMemoryPlatform>['storage']) {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(
    <SessionProvider session={session} storage={storage}>
      <AnnouncerProvider>
        <Commands />
      </AnnouncerProvider>
    </SessionProvider>,
  )
}

const vaultCommands = () =>
  getCommands()
    .filter((command) => command.id.startsWith('vault.'))
    .map((command) => command.title)

describe('the vault commands of the palette', () => {
  it('in the browser, offers a new vault', async () => {
    const platform = createMemoryPlatform()
    const session = createSession(platform, { save: () => undefined, now: () => now })
    await session.open()
    await session.create()

    mount(session, platform.storage)

    await expect.poll(vaultCommands).toEqual(['Novo cofre…'])
  })

  it('on a computer, opens another kept folder by its name, and makes no vault itself', async () => {
    const folders = createMemoryVaultFolders()
    const platform = createMemoryPlatform({ vaultFolders: folders })
    const session = createSession(platform, { save: () => undefined, now: () => now })
    await session.open()
    folders.nextPick('Atual')
    const atual = await folders.pick()
    if (atual === null) throw new Error('the memory dialog picks what it was told')
    await session.useFolder(atual)
    await createVault(folders.folder('Drive'), now)
    folders.nextPick('Drive')
    const drive = await folders.pick()
    const vaults = session.vaults()
    if (drive === null || vaults?.kind !== 'folders') throw new Error('a computer keeps folders')
    await vaults.keep(drive)

    mount(session, platform.storage)

    await expect.poll(vaultCommands).toEqual(['Abrir o cofre “Drive”'])
  })
})
