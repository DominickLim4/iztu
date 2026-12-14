import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import {
  createMemoryPlatform,
  createMemoryVaultFolders,
  type MemoryVaultFolders,
} from '@/platform/memory/memory'
import { SessionProvider, createSession, type FolderVaults, type Session } from '@/session'
import { TooltipProvider } from '@/ui'
import { createVault } from '@/vault'
import { DataSection } from './DataSection'
import type { OfflineControls } from './OfflineRows'
import { VaultFoldersPanel } from './VaultFoldersSection'

// On the computer, Configurações › Dados lists the vault folders kept: the one in use, and the
// others to open (the app starts again on it), keep or forget (the folder stays on the computer).
// The memory stand-in for the computer's folders plays the desktop's list (src-tauri workspaces).

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

const now = new Date('2026-12-13T10:00:00Z')

interface Mounted {
  session: Session
  folders: MemoryVaultFolders
  vaults: FolderVaults
}

/** The panel (or all of Dados) over a session on the folder `Atual`; `before` runs first. */
async function mount(
  before?: (mounted: Mounted) => Promise<void>,
  ui: 'panel' | 'data' = 'panel',
): Promise<Mounted> {
  const folders = createMemoryVaultFolders()
  const platform = createMemoryPlatform({ vaultFolders: folders })
  const session = createSession(platform, { save: () => undefined, now: () => now })
  await session.open()
  folders.nextPick('Atual')
  const picked = await folders.pick()
  if (picked === null) throw new Error('the memory dialog picks what it was told')
  await session.useFolder(picked)
  const vaults = session.vaults()
  if (vaults?.kind !== 'folders') throw new Error('a computer keeps its vaults in folders')
  const mounted = { session, folders, vaults }
  await before?.(mounted)
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(
    <SessionProvider session={session} storage={platform.storage}>
      <TooltipProvider>
        {ui === 'panel' ? <VaultFoldersPanel /> : <DataSection offline={{} as OfflineControls} />}
      </TooltipProvider>
    </SessionProvider>,
  )
  return mounted
}

/** Keeps the folder `name` (with a vault in it) before the panel shows. */
async function keptWithVault({ folders, vaults }: Mounted, name: string) {
  await createVault(folders.folder(name), now)
  folders.nextPick(name)
  const picked = await folders.pick()
  if (picked === null) throw new Error('picked')
  const result = await vaults.keep(picked)
  if (!result.ok) throw new Error('kept')
}

const list = () => page.getByRole('list', { name: 'Pastas de cofre guardadas neste computador' })
const rows = () => list().getByRole('listitem')
const inUse = () => rows().filter({ hasText: /Em uso/u })
const keepButton = () => page.getByRole('button', { name: 'Guardar outra pasta…' })

describe('Pastas de cofre, on the computer', () => {
  it('shows the folder in use by its name and whole path, marked, with nothing to forget', async () => {
    await mount()

    await expect.element(rows()).toHaveLength(1)
    const row = rows().first()
    await expect.element(row).toHaveAttribute('aria-current', 'true')
    await expect.element(row).toMatchTextContent(/^Atual/u)
    await expect.element(row.getByText('C:\\Pastas\\Atual')).toBeVisible()
    await expect.element(row).toMatchTextContent(/Em uso/u)
    expect(row.getByRole('button', { name: /^Abrir/u }).query()).toBeNull()

    await row.getByRole('button', { name: 'Mais ações de Atual' }).click()
    await expect.element(page.getByRole('menuitem', { name: 'Renomear…' })).toBeVisible()
    expect(page.getByRole('menuitem', { name: 'Esquecer esta pasta…' }).query()).toBeNull()
  })

  it('keeps a folder picked in the dialog, without leaving the folder in use', async () => {
    const { session, folders } = await mount()
    const before = session.getSnapshot().state
    await createVault(folders.folder('Drive'), now)
    folders.nextPick('Drive')

    await keepButton().click()

    await expect.element(rows()).toHaveLength(2)
    await expect.element(rows().nth(1)).toMatchTextContent(/^Drive/u)
    await expect
      .element(page.getByRole('status').filter({ hasText: /Drive/u }))
      .toMatchTextContent(/“Drive” está na lista/u)
    await expect.element(inUse()).toMatchTextContent(/^Atual/u)
    expect(session.getSnapshot().state).toBe(before)
  })

  it('makes an empty picked folder a new vault, and says so', async () => {
    const { folders } = await mount()
    folders.nextPick('Nova')

    await keepButton().click()

    await expect.element(rows()).toHaveLength(2)
    await expect.element(page.getByText(/“Nova” virou um cofre novo/u)).toBeVisible()
    expect(await folders.folder('Nova').stat('.studydom/vault.json')).not.toBeNull()
  })

  it('does nothing when the dialog is cancelled', async () => {
    const { folders } = await mount()
    folders.nextPick(null)

    await keepButton().click()

    await expect.element(keepButton()).toBeEnabled()
    expect(page.getByRole('alert').query()).toBeNull()
    await expect.element(rows()).toHaveLength(1)
  })

  it('says a folder is on the list already, and a folder with other files cannot be kept', async () => {
    const { folders } = await mount((mounted) => keptWithVault(mounted, 'Drive'))
    folders.nextPick('Drive')

    await keepButton().click()
    await expect.element(page.getByRole('alert')).toMatchTextContent(/“Drive” já está na lista/u)

    await folders.folder('Documentos').write('carta.docx', 'x')
    folders.nextPick('Documentos')
    await keepButton().click()
    await expect.element(page.getByRole('alert')).toMatchTextContent(/“Documentos” já tem outros/u)
    await expect.element(rows()).toHaveLength(2)
  })

  it('names the folder in use when it is picked again', async () => {
    const { folders } = await mount()
    folders.nextPick('Atual')

    await keepButton().click()

    await expect.element(page.getByRole('alert')).toMatchTextContent(/já é a pasta em uso/u)
  })

  it('opens another kept folder and moves the keyboard to it; the one before stays listed', async () => {
    const { session } = await mount((mounted) => keptWithVault(mounted, 'Drive'))

    await rows().nth(1).getByRole('button', { name: 'Abrir Drive' }).click()

    await expect.element(inUse()).toMatchTextContent(/^Drive/u)
    await expect.element(inUse().getByText('Drive', { exact: true })).toHaveFocus()
    await expect.element(rows()).toHaveLength(2)
    await expect.poll(async () => (await session.vaults()?.list())?.[0]?.folderName).toBe('Drive')
  })

  it('says a kept folder is not there now, before and after trying to open it', async () => {
    const { folders } = await mount(async (mounted) => {
      await keptWithVault(mounted, 'Drive')
      mounted.folders.lose('Drive')
    })

    const row = rows().nth(1)
    await expect.element(row).toMatchTextContent(/Não encontrada agora/u)
    await row.getByRole('button', { name: 'Abrir Drive' }).click()

    await expect
      .element(page.getByRole('alert'))
      .toMatchTextContent(/“Drive” não foi encontrada.*Google Drive.*continua na pasta em uso/u)
    expect(await folders.current()).toMatchObject({ name: 'Atual' })
  })

  it('forgets a folder after a confirmation saying the folder stays on the computer', async () => {
    const { folders } = await mount(async (mounted) => {
      await keptWithVault(mounted, 'Drive')
      await mounted.folders.folder('Drive').write('notes/a.md', 'fica')
    })

    await rows().nth(1).getByRole('button', { name: 'Mais ações de Drive' }).click()
    await page.getByRole('menuitem', { name: 'Esquecer esta pasta…' }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Esquecer “Drive”?' })
    await expect.element(confirm).toMatchTextContent(/continuam no computador/u)
    await expect.element(confirm).toMatchTextContent(/nada é apagado/u)
    await expect.element(confirm.getByText('C:\\Pastas\\Drive')).toBeVisible()
    // The keyboard starts on Cancelar, never on the answer that changes something.
    await expect.element(confirm.getByRole('button', { name: 'Cancelar' })).toHaveFocus()

    await confirm.getByRole('button', { name: 'Esquecer pasta' }).click()

    await expect.element(confirm).not.toBeInTheDocument()
    await expect.element(rows()).toHaveLength(1)
    await expect
      .element(page.getByRole('status').filter({ hasText: /saiu/u }))
      .toMatchTextContent(/“Drive” saiu da lista/u)
    // Its row is gone: the keyboard goes to the folder in use.
    await expect.element(inUse().getByText('Atual', { exact: true })).toHaveFocus()
    expect((await folders.folder('Drive').readText('notes/a.md')).text).toBe('fica')
  })

  it('cancelling the confirmation keeps the folder and gives the keyboard back to its "⋯"', async () => {
    await mount((mounted) => keptWithVault(mounted, 'Drive'))

    const more = rows().nth(1).getByRole('button', { name: 'Mais ações de Drive' })
    await more.click()
    await page.getByRole('menuitem', { name: 'Esquecer esta pasta…' }).click()
    await userEvent.keyboard('{Escape}')

    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument()
    await expect.element(more).toHaveFocus()
    await expect.element(rows()).toHaveLength(2)
  })

  it('renames a folder on this computer, and empty brings back the folder’s name', async () => {
    await mount((mounted) => keptWithVault(mounted, 'Drive'))

    await rows().nth(1).getByRole('button', { name: 'Mais ações de Drive' }).click()
    await page.getByRole('menuitem', { name: 'Renomear…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Renomear “Drive”' })
    await expect.element(dialog).toMatchTextContent(/Deixe vazio para voltar a “Drive”/u)
    await userEvent.keyboard('Faculdade{Enter}')

    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(rows().nth(1)).toMatchTextContent(/^Faculdade/u)
    await expect.element(rows().nth(1)).toMatchTextContent(/C:\\Pastas\\Drive/u)
  })

  it('changes nothing and offers nothing while the list does not read well', async () => {
    await mount(({ folders }) => {
      folders.breakList(true)
      return Promise.resolve()
    })

    await expect.element(page.getByText(/Não foi possível ler a lista de pastas/u)).toBeVisible()
    expect(keepButton().query()).toBeNull()
    expect(list().query()).toBeNull()
  })

  it('shows in Dados beside the folder in use, and not the browser’s vaults', async () => {
    await mount(undefined, 'data')

    await expect.element(page.getByRole('heading', { name: 'Pastas de cofre' })).toBeVisible()
    await expect.element(list()).toBeVisible()
    expect(page.getByRole('heading', { name: 'Cofres neste navegador' }).query()).toBeNull()
  })
})
