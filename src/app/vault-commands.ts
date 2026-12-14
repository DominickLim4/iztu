import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { askForNewVault, vaultLabels } from '@/features/settings'
import { registerCommands, type Command } from '@/kernel'
import { useSession, useSessionSnapshot, type KeptVaultEntry, type Session } from '@/session'
import { navigate } from '@/app/router'
import { strings } from '@/app/strings'
import { useAnnounce } from './shell/Announcer'

// The vaults kept, from anywhere: one "Abrir o cofre …" per other vault in the command palette
// and, in the browser, "Novo cofre…"; and a line when this page opens another vault (a switch
// here, in another tab or from the palette), said only to someone who keeps more than one.
// On a computer the vaults are folders: opening one starts the app again on it, and a new one is
// a folder picked in the system's dialog, which opens only from a click in Configurações › Dados,
// so the palette has no "Novo cofre…" there.

/**
 * The vaults kept, read again whenever the open vault changes or one is changed here. When this
 * page has opened another vault, `opened` is told its label once the list knows it.
 */
function useKeptVaults(opened: (label: string, count: number) => void): KeptVaultEntry[] {
  const vaults = useSession().vaults()
  const { state } = useSessionSnapshot()
  const openVaultId = state.status === 'ready' ? state.vault.info.vaultId : null
  const [kept, setKept] = useState<KeptVaultEntry[]>([])
  const lastOpen = useRef<string | null>(null)

  useEffect(() => {
    if (vaults === null || openVaultId === null) return
    let say = lastOpen.current !== null && lastOpen.current !== openVaultId
    lastOpen.current = openVaultId
    let current = true
    const read = () => {
      vaults.list().then(
        (list) => {
          if (!current) return
          setKept(list)
          const open = list.find((vault) => vault.open)
          if (!say || open === undefined) return
          say = false
          opened(vaultLabels(list).get(open.id) ?? '', list.length)
        },
        // A record of the vaults that does not read well offers no vault to open.
        () => {
          if (current) setKept([])
        },
      )
    }
    read()
    const stop = vaults.subscribe(read)
    return () => {
      current = false
      stop()
    }
  }, [vaults, openVaultId, opened])
  return kept
}

/** "Novo cofre…": Configurações › Dados, with its dialog open. */
function newVaultCommand(session: Session): Command {
  return {
    id: 'vault.new',
    title: strings.commands.newVault,
    group: strings.commands.groups.vault,
    keywords: ['cofre', 'novo', 'criar', 'vault', 'separado'],
    run: () => {
      navigate({ name: 'settings', section: 'dados' })
      askForNewVault()
    },
    when: () => session.getSnapshot().task === null,
  }
}

export function useVaultCommands(): void {
  const session = useSession()
  const vaults = session.vaults()
  const announce = useAnnounce()
  const opened = useCallback(
    (label: string, count: number) => {
      // Someone with one vault never hears about vaults.
      if (count > 1) announce(strings.status.vaultOpened(label), 'positive')
    },
    [announce],
  )
  const kept = useKeptVaults(opened)
  const labels = vaultLabels(kept)

  const others = kept.filter((vault) => !vault.open)
  const key = others.map((vault) => `${vault.id}:${labels.get(vault.id) ?? ''}`).join('|')
  useLayoutEffect(() => {
    if (vaults === null) return
    const labelled = others.map((vault) => ({ vault, label: labels.get(vault.id) ?? '' }))
    const inBrowser = vaults.kind === 'storage'
    return registerCommands([
      ...(inBrowser ? [newVaultCommand(session)] : []),
      ...labelled.map(({ vault, label }) => ({
        id: `vault.open:${vault.id}`,
        title: strings.commands.openVault(label),
        group: strings.commands.groups.vault,
        keywords: ['cofre', 'trocar', 'abrir', 'vault'],
        run: async () => {
          const result = await vaults.switchTo(vault.id)
          if (!result.ok) announce(strings.status.vaultOpenFailed(label), 'negative')
        },
        when: () => session.getSnapshot().task === null,
      })),
    ])
    // `key` holds what the commands are made of: the other vaults and their names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announce, key, session, vaults])
}
