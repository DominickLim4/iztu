import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

// Perfil around the shell while a vault is open. Right after the first screen, a small part of it
// loads (./chip): the chip its entry shows (avatar, name, level) and what watches for a new level or
// badge, says it on the status line and lights the chip (`ProfileLive`). The screen comes on its
// own, on first use (./route). This file stays light: the first load carries it.

type ChipModule = typeof import('./chip')

let chipPromise: Promise<ChipModule> | null = null

/** The chip's code, kept once it arrived; a failed load is forgotten, so the next loads. */
function loadChip(): Promise<ChipModule> {
  chipPromise ??= import('./chip').catch((error: unknown) => {
    chipPromise = null
    throw error
  })
  return chipPromise
}

export interface ProfileShown {
  /** The chip's code, once it arrived. */
  chip: ChipModule | null
  /** The level, once the watcher read it; null before. */
  level: number | null
  /** Bumped each time there is something to celebrate: the chip lights up once. */
  celebration: number
}

const ProfileContext = createContext<ProfileShown>({ chip: null, level: null, celebration: 0 })

/** What Perfil's entry shows now; the plain row before the provider's chip arrives. */
export function useProfileShown(): ProfileShown {
  return useContext(ProfileContext)
}

const bump = (value: number) => value + 1

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [chip, setChip] = useState<ChipModule | null>(null)
  const [level, setLevel] = useState<number | null>(null)
  const [celebration, setCelebration] = useState(0)

  useEffect(() => {
    let current = true
    loadChip().then(
      (module) => {
        if (current) setChip(module)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [])

  const celebrate = useCallback(() => {
    setCelebration(bump)
  }, [])
  const shown = useMemo<ProfileShown>(
    () => ({ chip, level, celebration }),
    [chip, level, celebration],
  )
  const Live = chip?.ProfileLive
  return (
    <ProfileContext value={shown}>
      {children}
      {Live === undefined ? null : <Live onLevel={setLevel} onCelebrate={celebrate} />}
    </ProfileContext>
  )
}
