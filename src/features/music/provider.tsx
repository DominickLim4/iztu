import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { getModules, go, registerModuleCommands, useModuleHost } from '@/kernel'
import { useOnline } from '@/ui/online'
import { MUSIC_PROVIDERS, musicKey } from '@/vault'
import { MusicAccountsProvider, useMusicAccounts } from './MusicAccountsContext'
import { MusicProvider, useMusic } from './MusicContext'
import { MUSIC_ID, MUSIC_SECTION } from './ids'
import type { MusicStart } from './start'
import { musicStrings } from './strings'
import { MusicSwitchContext } from './switch-context'
import { appRedirectUri } from './wiring'

// The player's provider, mounted around the shell by the module registry: the device switch, the
// feature's state and its palette commands. What the shell shows of it (the top bar's segment, the
// dock, Configurações › Música) is drawn inside it; nothing here depends on the route.

/** The provider of the player, handed what the module's start made before the first render. */
export function MusicModuleProvider({
  start,
  children,
}: {
  start: MusicStart
  children: ReactNode
}) {
  const { state, accounts, youtubePlays } = start
  const enabled = useSyncExternalStore(state.subscribe, state.getSnapshot)
  const online = useOnline()
  const { announce } = useModuleHost()
  const say = useCallback(
    (message: string, tone: 'positive' | 'negative') => {
      announce(message, tone)
    },
    [announce],
  )
  return (
    <MusicSwitchContext value={state}>
      <MusicProvider
        enabled={enabled}
        online={online}
        appOrigin={location.origin}
        youtubePlays={youtubePlays}
        announce={say}
      >
        <MusicAccountsProvider
          accounts={accounts}
          redirectUri={appRedirectUri()}
          origin={location.origin}
        >
          <MusicCommands />
          <AccountCommands />
          {children}
        </MusicAccountsProvider>
      </MusicProvider>
    </MusicSwitchContext>
  )
}

/** Registers the player's commands in its namespace while the module is installed. */
function register(commands: Parameters<typeof registerModuleCommands>[1]): () => void {
  const definition = getModules().byId(MUSIC_ID)
  if (definition === undefined) return () => undefined
  return registerModuleCommands(definition, commands)
}

const text = musicStrings.commands

/** "Conectar ao …" for each provider with a Client ID and no link, while the player is on. */
function AccountCommands() {
  const { enabled } = useMusic()
  const controller = useMusicAccounts()
  const { announce } = useModuleHost()
  const accounts = controller?.accounts ?? null
  const snapshot = controller?.snapshot ?? null
  useEffect(() => {
    if (!enabled || accounts === null || snapshot === null) return undefined
    const connectable = MUSIC_PROVIDERS.filter((provider) => {
      const view = snapshot.accounts[provider]
      return view.clientId !== null && (view.status === 'unlinked' || view.status === 'ended')
    })
    return register(
      connectable.map((provider) => ({
        id: `music.connect.${provider}`,
        title: musicStrings.accounts.connect(provider),
        group: text.group,
        keywords: ['musica', 'conta', 'login', 'entrar', 'playlists'],
        run: () => {
          void accounts.connect(provider).then((result) => {
            if (result !== 'left') announce(musicStrings.accounts.errors[result], 'negative')
          })
        },
      })),
    )
  }, [accounts, announce, enabled, snapshot])
  return null
}

function MusicCommands() {
  const music = useMusic()
  const { enabled, current, dock, player, library } = music
  const playing = player.state === 'playing' || player.state === 'buffering'
  useEffect(() => {
    if (!enabled) {
      return register([
        {
          id: 'music.setup',
          title: text.setup,
          group: text.group,
          keywords: ['musica', 'spotify', 'youtube', 'player', 'tocar'],
          run: () => {
            go({ name: 'settings', section: MUSIC_SECTION })
          },
        },
      ])
    }
    return register([
      {
        id: 'music.open',
        title: text.openPlayer,
        group: text.group,
        keywords: ['musica', 'player', 'spotify', 'youtube'],
        run: music.openDock,
        when: () => dock !== 'open',
      },
      {
        id: 'music.hide',
        title: text.hidePlayer,
        group: text.group,
        keywords: ['musica', 'player', 'minimizar'],
        run: music.toggleDock,
        when: () => dock === 'open' && current !== null,
      },
      {
        id: 'music.close',
        title: text.closePlayer,
        group: text.group,
        keywords: ['musica', 'player', 'parar'],
        run: music.closeDock,
        when: () => dock !== 'closed' || current !== null,
      },
      {
        id: 'music.add',
        title: text.addByLink,
        group: text.group,
        keywords: ['musica', 'link', 'playlist', 'spotify', 'youtube', 'adicionar'],
        run: () => {
          music.startAdding()
          music.focusAddField()
        },
      },
      {
        id: 'music.toggle',
        title: playing ? text.pause : text.resume,
        group: text.group,
        keywords: ['musica', 'tocar', 'pausar', 'play', 'pause'],
        run: music.togglePlay,
        when: () => current !== null && (player.ready || music.parked),
      },
      ...(library.status === 'ready' ? library.items : []).map((item) => ({
        id: `music.play.${musicKey(item)}`,
        title: text.play(item.name),
        group: text.group,
        keywords: ['musica', 'tocar', musicStrings.providerName(item.provider).toLowerCase()],
        run: () => {
          music.play(item)
        },
      })),
    ])
  }, [current, dock, enabled, library, music, player.ready, playing])
  return null
}
