import { Play } from 'lucide-react'
import { placeHref } from '@/kernel'
import { studyLabels } from './labels'
import { studyPlace } from './places'
import './home-block.css'

// Estudar agora's block on Início: one quiet button, with what it does beside it. It came with the
// definition (the first load carries it): small, and Início shows it at once, offline too.

const text = studyLabels.block

export function StudyNowBlock() {
  return (
    <p className="home-study-now">
      <a
        className="ui-button ui-press"
        data-variant="secondary"
        data-size="sm"
        href={placeHref(studyPlace)}
      >
        <Play aria-hidden="true" />
        <span className="ui-button-label">{text.button}</span>
      </a>
      <span className="home-muted">{text.hint}</span>
    </p>
  )
}
