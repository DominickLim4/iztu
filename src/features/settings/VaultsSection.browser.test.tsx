import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform, MemoryVaultStorage } from '@/platform/memory/memory'
import type { Platform } from '@/platform/types'
import { SessionProvider, createSession, type Session } from '@/session'
import { TooltipProvider } from '@/ui'
import { exportVault } from '@/vault'
import { VaultsPanel } from './VaultsSection'

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

const today = new Date(2026, 11, 13, 9, 30)

/** The panel over a session on a vault of its own; `before` runs once the vault exists. */
async function mount(
  storage = new MemoryVaultStorage(),
  before?: (platform: Platform, session: Session) => Promise<void>,
): Promise<{ session: Session; platform: Platform }> {
  const platform = createMemoryPlatform({ vaultStorage: storage })
  const session = createSession(platform, { save: () => undefined, now: () => today })
  await session.open()
  await session.create()
  await before?.(platform, session)
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(
    <SessionProvider session={session} storage={platform.storage}>
      <TooltipProvider>
        <VaultsPanel />
      </TooltipProvider>
    </SessionProvider>,
  )
  await expect.element(page.getByRole('list', { name: /Cofres guardados/u })).toBeVisible()
  return { session, platform }
}

const list = () => page.getByRole('list', { name: /Cofres guardados/u })
const rows = () => list().getByRole('listitem')
const openRow = () => rows().filter({ hasText: /Aberto/u })

async function createNamed(name: string) {
  await page.getByRole('button', { name: 'Novo cofre' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo cofre' })
  await expect.element(dialog.getByRole('textbox', { name: 'Nome' })).toHaveFocus()
  await userEvent.keyboard(name)
  await dialog.getByRole('button', { name: 'Criar e abrir' }).click()
  await expect.element(dialog).not.toBeInTheDocument()
}

describe('Cofres neste navegador', () => {
  it('with one vault: shows it open, by the day it was made, with nothing to remove', async () => {
    await mount()

    await expect.element(rows()).toHaveLength(1)
    const row = rows().first()
    await expect.element(row).toHaveAttribute('aria-current', 'true')
    await expect.element(row).toMatchTextContent(/^Cofre de \d+ de \w+ de \d{4}/u)
    await expect.element(row).toMatchTextContent(/Aberto/u)
    expect(row.getByRole('button', { name: /^Abrir/u }).query()).toBeNull()

    await row.getByRole('button', { name: /^Mais ações de Cofre de/u }).click()
    await expect.element(page.getByRole('menuitem', { name: 'Renomear…' })).toBeVisible()
    expect(page.getByRole('menuitem', { name: 'Apagar este cofre…' }).query()).toBeNull()
  })

  it('creates a named vault, opens it, keeps the first one, and opens that one again', async () => {
    const { session } = await mount()
    const first = session.getSnapshot().state

    await createNamed('Trabalho')

    await expect.element(rows()).toHaveLength(2)
    await expect.element(openRow()).toMatchTextContent(/^Trabalho/u)
    // The keyboard lands on the vault now open: the button pressed is gone.
    await expect.element(openRow().getByText('Trabalho')).toHaveFocus()
    expect(session.getSnapshot().state).not.toEqual(first)

    await rows()
      .first()
      .getByRole('button', { name: /^Abrir Cofre de/u })
      .click()

    await expect.element(openRow()).toMatchTextContent(/^Cofre de/u)
    const state = session.getSnapshot().state
    expect(state.status === 'ready' && first.status === 'ready').toBe(true)
    if (state.status === 'ready' && first.status === 'ready') {
      expect(state.vault.info.vaultId).toBe(first.vault.info.vaultId)
    }
  })

  it('refuses a name too long, saying why, and keeps the dialog', async () => {
    const { session } = await mount()
    await page.getByRole('button', { name: 'Novo cofre' }).click()
    const dialog = page.getByRole('dialog', { name: 'Novo cofre' })

    await userEvent.keyboard('a'.repeat(61))
    await dialog.getByRole('button', { name: 'Criar e abrir' }).click()

    await expect
      .element(dialog.getByRole('textbox', { name: 'Nome' }))
      .toHaveAttribute('aria-invalid', 'true')
    await expect.element(dialog).toMatchTextContent(/Use até 60 caracteres/u)
    expect(await session.vaults()?.list()).toHaveLength(1)

    // Esc gives up, and the keyboard is back on the button that opened it.
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: 'Novo cofre' })).toHaveFocus()
  })

  it('renames a vault on this device and shows the new name', async () => {
    await mount()

    await rows()
      .first()
      .getByRole('button', { name: /^Mais ações de/u })
      .click()
    await page.getByRole('menuitem', { name: 'Renomear…' }).click()
    const dialog = page.getByRole('dialog', { name: /^Renomear/u })
    await expect.element(dialog.getByRole('textbox', { name: 'Nome' })).toHaveFocus()
    await userEvent.keyboard('Faculdade{Enter}')

    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(rows().first()).toMatchTextContent(/^Faculdade/u)
    // Back on the row's "⋯", which opened it.
    await expect
      .element(rows().first().getByRole('button', { name: 'Mais ações de Faculdade' }))
      .toHaveFocus()
  })

  it('removes another vault only after a confirmation that names it and starts on Cancelar', async () => {
    const { platform } = await mount(undefined, async (platform) => {
      await platform.workspaces?.create()
    })
    await expect.element(rows()).toHaveLength(2)
    const other = rows().nth(1)
    const more = other.getByRole('button', { name: /^Mais ações de/u })

    await more.click()
    await page.getByRole('menuitem', { name: 'Apagar este cofre…' }).click()
    const dialog = page.getByRole('alertdialog', { name: /^Apagar “Cofre de/u })
    await expect.element(dialog).toMatchTextContent(/apagado deste navegador, para sempre/u)
    await expect.element(dialog.getByRole('button', { name: 'Fazer cópia antes' })).toBeVisible()
    await expect.element(dialog.getByRole('button', { name: 'Cancelar' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(more).toHaveFocus()
    await expect.element(rows()).toHaveLength(2)

    await more.click()
    await page.getByRole('menuitem', { name: 'Apagar este cofre…' }).click()
    await page.getByRole('button', { name: 'Apagar cofre' }).click()

    await expect.element(rows()).toHaveLength(1)
    await expect.element(page.getByRole('status').last()).toMatchTextContent(/foi apagado/u)
    expect(await platform.workspaces?.list()).toHaveLength(1)
  })

  it('says a vault already kept here is, offers it, and adds nothing', async () => {
    const zip: { bytes: Uint8Array | null } = { bytes: null }
    await mount(undefined, async (_platform, session) => {
      const fs = session.vaultFs()
      if (fs === null) throw new Error('no vault')
      zip.bytes = await exportVault(fs)
      // Another vault becomes the open one: the archive is of the vault left.
      const vaults = session.vaults()
      if (vaults?.kind !== 'storage') throw new Error('the browser keeps its vaults')
      const made = await vaults.create('Outro')
      if (!made.ok) throw new Error('not created')
    })
    await expect.element(rows()).toHaveLength(2)

    await userEvent.upload(
      page.getByLabelText('Arquivo da cópia para importar como novo cofre'),
      new File([zip.bytes as Uint8Array<ArrayBuffer>], 'copia.zip', { type: 'application/zip' }),
    )

    const alert = page.getByRole('alert')
    await expect
      .element(alert)
      .toMatchTextContent(/Esse cofre já está neste navegador, como “Cofre de/u)
    expect(page.getByRole('alertdialog').query()).toBeNull()
    await expect.element(rows()).toHaveLength(2)

    await alert.getByRole('button', { name: /^Abrir “Cofre de/u }).click()
    await expect.element(openRow()).toMatchTextContent(/^Cofre de/u)
  })

  it('cannot list the vaults when their record does not read well, and offers nothing that writes', async () => {
    const storage = new MemoryVaultStorage()
    const platform = createMemoryPlatform({ vaultStorage: storage })
    const session = createSession(platform, { save: () => undefined, now: () => today })
    await session.open()
    await session.create()
    storage.registry = '{ isto não é json'
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    root.render(
      <SessionProvider session={session} storage={platform.storage}>
        <TooltipProvider>
          <VaultsPanel />
        </TooltipProvider>
      </SessionProvider>,
    )

    await expect.element(page.getByText(/Não foi possível ler a lista de cofres/u)).toBeVisible()
    expect(page.getByRole('list').query()).toBeNull()
    expect(page.getByRole('button', { name: 'Novo cofre' }).query()).toBeNull()
    expect(page.getByRole('button', { name: 'Mais opções de cofres' }).query()).toBeNull()
    await expect.element(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
    expect(storage.registry).toBe('{ isto não é json')
  })
})
