import { BookOpen, Braces, CalendarCheck, NotebookPen, Repeat, Timer } from 'lucide-react'
import type { ComponentType } from 'react'
import { getModules, profileFactSlot, type ProfileFactValue } from '@/kernel'
import { useIndexData } from '@/session'
import type { ProfileTotals, VaultIndex } from '@/vault'
import { CountUp } from './CountUp'
import { profileStrings as text } from './strings'

function Tile({
  icon: Icon,
  label,
  value,
  format,
  detail,
}: {
  icon: ComponentType<{ 'aria-hidden'?: boolean | 'true' }>
  label: string
  value: number
  format?: (value: number) => string
  detail: string
}) {
  return (
    <div className="pf-tile">
      <dt className="pf-tile-label">
        <Icon aria-hidden="true" />
        {label}
      </dt>
      <dd className="pf-tile-value">
        <CountUp value={value} {...(format === undefined ? {} : { format })} />
      </dd>
      <dd className="pf-tile-detail">{detail}</dd>
    </div>
  )
}

/** The totals in six plain tiles, each a big number and one line of detail. Zero is zero. */
export function Numbers({ totals, longest }: { totals: ProfileTotals; longest: number }) {
  const solved = totals.solvedByDifficulty
  const t = text.numbers
  return (
    <dl className="pf-tiles">
      <Tile
        icon={Timer}
        label={t.focusTime}
        value={totals.focusMinutes}
        format={t.focusHours}
        detail={t.focusSessions(totals.focusSessions)}
      />
      <Tile
        icon={CalendarCheck}
        label={t.days}
        value={totals.studyDays}
        detail={t.record(longest)}
      />
      <Tile
        icon={Repeat}
        label={t.reviewed}
        value={totals.reviews}
        detail={t.reviewedSplit(totals.cardReviews, totals.problemReviews)}
      />
      <Tile
        icon={Braces}
        label={t.solved}
        value={totals.problemsSolved}
        detail={t.solvedSplit(solved.easy, solved.medium, solved.hard, solved.unknown)}
      />
      <Tile
        icon={BookOpen}
        label={t.lessons}
        value={totals.lessonsDone}
        detail={t.lessonsCourses(totals.coursesDone)}
      />
      <Tile
        icon={NotebookPen}
        label={t.reading}
        value={totals.notesStudied}
        detail={t.writing(totals.postsPublished, totals.packs)}
      />
      <ModuleTiles />
    </dl>
  )
}

interface ModuleTile extends ProfileFactValue {
  key: string
}

/** The numbers modules add (`profileFactSlot`), each once it has one; in the order of the modules. */
async function readModuleTiles(index: VaultIndex): Promise<ModuleTile[]> {
  const entries = [...getModules().slot(profileFactSlot).entries()]
  const read = await Promise.all(
    entries.map(async ([key, entry]) => {
      const fact = await entry.value.read(index).catch(() => null)
      return fact === null ? null : { ...fact, key: `${entry.module.id}:${key}` }
    }),
  )
  return read.flatMap((tile) => (tile === null ? [] : [tile]))
}

function ModuleTiles() {
  const tiles = useIndexData(readModuleTiles)
  if (tiles.status !== 'ready') return null
  return tiles.value.map((tile) => (
    <Tile
      key={tile.key}
      icon={tile.Icon}
      label={tile.label}
      value={tile.value}
      {...(tile.format === undefined ? {} : { format: tile.format })}
      detail={tile.detail}
    />
  ))
}
