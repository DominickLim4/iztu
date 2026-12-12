import { ArrowLeft } from 'lucide-react'
import { lazy, type MouseEvent } from 'react'
import { placeHref, usePane, type FencedBlockProps, type NoteAccessoryProps } from '@/kernel'
import { useCoursesServices } from './context'
import { coursesLabels as text } from './labels'
import { coursesPlace } from './places'
import { loadCoursesCode } from './provider'
import './accessories.css'

// What Cursos draws in the notes, wherever a note shows (the notes area, a lesson on its course's
// screen, a quiz in Revisão): the activities written in a note ('quiz', 'exercise', 'card' blocks),
// the bar of a lesson, and the way back from a course's course.md to the course. The activities and
// the lesson's bar arrive with the screens' code, the first time a note shows one; the way back is
// drawn at once. Light: the module's definition holds this file.

const LazyActivity = lazy(() => loadCoursesCode().then((code) => ({ default: code.ActivityBlock })))
const LazyLessonBar = lazy(() => loadCoursesCode().then((code) => ({ default: code.LessonBar })))

/** An activity of a note, answered where it shows (its answers go to the log). */
export function ActivityAccessory(props: FencedBlockProps) {
  const services = useCoursesServices()
  return <LazyActivity {...props} services={services} />
}

/** A lesson's bar, above its text and after it, in the notes editor. */
export function LessonAccessory({ path, placement, open }: NoteAccessoryProps) {
  const services = useCoursesServices()
  return <LazyLessonBar path={path} placement={placement} open={open} services={services} />
}

/** On a course's course.md: back to the course (to the pane that shows it, when one does). */
export function CourseFileAccessory({ path, placement }: NoteAccessoryProps) {
  const pane = usePane()
  if (placement !== 'top') return null
  const course = coursesPlace({ screen: 'course', dir: path.slice(0, path.lastIndexOf('/')) })
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (pane.focusOther(course)) event.preventDefault()
  }
  return (
    <nav className="crs-file-bar" aria-label={text.courseFile}>
      <span className="crs-file-bar-kind">{text.courseFile}</span>
      <a className="crs-file-bar-link" href={placeHref(course)} onClick={onClick}>
        <ArrowLeft aria-hidden="true" />
        {text.backToCourse}
      </a>
    </nav>
  )
}
