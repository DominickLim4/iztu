import { Moon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useToday } from '@/session'
import { useDayClosed } from './closed'
import { closeDayEmphasis } from './emphasis'
import { openDayClose } from './opening'
import { dayCloseStrings } from './strings'
import './home-block.css'

// "Fechar o dia" on Início, loaded when Início shows it: before 18 h a quiet line with the action;
// from 18 h, a band of its own with a sentence and the button. Once the day was closed, it says so
// (closing again stays open). It draws its own frame: Início puts it in its row as it is.

const text = dayCloseStrings.block

/** The time, again each minute: the band comes at 18 h without a reload. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date())
    }, 60_000)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return now
}

export function CloseDayBlock() {
  const id = useId()
  const now = useNow()
  const closed = useDayClosed(useToday())
  const emphasis = closeDayEmphasis(now) && closed !== true
  const sentence = closed === true ? text.closed : emphasis ? text.evening : text.early
  return (
    <section className="home-close" aria-labelledby={id} data-emphasis={emphasis ? '' : undefined}>
      <h2 id={id} className="ui-visually-hidden">
        {text.title}
      </h2>
      {emphasis ? <Moon className="home-close-icon" aria-hidden="true" /> : null}
      <p className="home-close-text">{sentence}</p>
      <button
        type="button"
        className={emphasis ? 'ui-button ui-press' : 'home-quiet-action'}
        data-variant={emphasis ? 'secondary' : undefined}
        data-size={emphasis ? 'sm' : undefined}
        onClick={openDayClose}
      >
        <span className="ui-button-label">{text.action}</span>
      </button>
    </section>
  )
}
