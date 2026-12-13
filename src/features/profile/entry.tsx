import { UserRound } from 'lucide-react'
import type { EntryProps } from '@/kernel'
import { profileLabels as text } from './labels'
import { useProfileShown } from './provider'

/**
 * The way to Perfil: avatar, name and level, as a row of the navigation (at the foot of the
 * sidebar and of the phone's menu, at the end of the menu bar's row). Until the chip's code is
 * there, a plain "Perfil" row with a figure stands in.
 */
export function ProfileEntry({ href, current, onNavigate }: EntryProps) {
  const { chip, level, celebration } = useProfileShown()
  if (chip === null) {
    return (
      <a
        href={href}
        className="app-nav-item"
        aria-current={current ? 'page' : undefined}
        onClick={onNavigate}
      >
        <UserRound aria-hidden="true" />
        <span className="app-nav-label">{text.name}</span>
      </a>
    )
  }
  const { ProfileChip } = chip
  return (
    <ProfileChip
      href={href}
      current={current}
      level={level}
      celebration={celebration}
      {...(onNavigate === undefined ? {} : { onNavigate })}
    />
  )
}
