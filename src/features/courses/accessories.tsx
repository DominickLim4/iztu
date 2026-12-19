import { lazy } from 'react'
import type { FencedBlockProps } from '@/kernel'
import { useActivityServices } from './context'
import { loadActivitiesCode } from './provider'

// What the module draws in the notes, wherever a note shows (the notes area, a quiz in Revisão):
// the activities written in a note ('quiz', 'exercise', 'card' blocks). They arrive with the
// activities' code, the first time a note shows one. Light: the module's definition holds this file.

const LazyActivity = lazy(() =>
  loadActivitiesCode().then((code) => ({ default: code.ActivityBlock })),
)

/** An activity of a note, answered where it shows (its answers go to the log). */
export function ActivityAccessory(props: FencedBlockProps) {
  const services = useActivityServices()
  return <LazyActivity {...props} services={services} />
}
