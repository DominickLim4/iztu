import { Check, X } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { InlineMarkdown } from '@/ui'
import { optionMark, type OptionMark, type QuestionContent } from './data'
import { letter, questionsStrings } from './strings'

const s = questionsStrings.session

export interface OptionCardsProps {
  content: QuestionContent
  /** The options chosen so far; once answered, what was answered. */
  chosen: readonly number[]
  /** Whether the answer is out: the cards stop choosing and show right and wrong. */
  shown: boolean
  /** Certo ou errado: two big cards without letters. */
  truefalse: boolean
  /** The id of the statement, which names the group. */
  labelledBy: string
  onChoose: (index: number) => void
  /** Enter on a card already chosen answers. */
  onAnswer: () => void
}

const MARK_TEXT: Record<OptionMark, string> = {
  right: s.markRight,
  'right-chosen': s.markRightChosen,
  'wrong-chosen': s.markWrongChosen,
}

/**
 * The options of a question as cards: the whole card is the target, with its letter, its text and
 * its state. One right option makes a radio group with one tab stop (the chosen card, or the
 * first); several make a group of checkboxes, each a tab stop. In both the arrows move between the
 * cards, Space or Enter chooses, and Enter on a chosen card answers. Once the answer is out the
 * cards stay readable (each says what it was) but choose nothing.
 */
export function OptionCards({
  content,
  chosen,
  shown,
  truefalse,
  labelledBy,
  onChoose,
  onAnswer,
}: OptionCardsProps) {
  const many = content.answer.length > 1
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const count = content.options.length
  // The one tab stop of a radio group: the card last reached, else the chosen one, else the first.
  const [reached, setReached] = useState<number | null>(null)
  // A choice made (by click, key or letter) makes the chosen card the stop again.
  const chosenKey = chosen.join(',')
  const [seenChosen, setSeenChosen] = useState(chosenKey)
  if (seenChosen !== chosenKey) {
    setSeenChosen(chosenKey)
    setReached(null)
  }
  const stop = reached ?? chosen[0] ?? 0

  const move = (event: KeyboardEvent<HTMLButtonElement>, from: number) => {
    const to =
      event.key === 'ArrowDown' || event.key === 'ArrowRight'
        ? (from + 1) % count
        : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? (from - 1 + count) % count
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? count - 1
              : -1
    if (to < 0) return false
    event.preventDefault()
    setReached(to)
    listRef.current?.querySelectorAll<HTMLButtonElement>('.qz-option')[to]?.focus()
    return true
  }

  return (
    <div
      ref={listRef}
      className="qz-options"
      data-kind={truefalse ? 'truefalse' : 'choice'}
      data-shown={shown || undefined}
      role={many ? 'group' : 'radiogroup'}
      aria-labelledby={labelledBy}
    >
      {content.options.map((option, index) => {
        const isChosen = chosen.includes(index)
        const mark = shown ? optionMark(content, chosen, index) : undefined
        const tone = mark === undefined ? undefined : mark === 'wrong-chosen' ? 'wrong' : 'right'
        return (
          <button
            key={index}
            type="button"
            className="qz-option ui-press"
            role={many ? 'checkbox' : 'radio'}
            aria-checked={isChosen}
            aria-disabled={shown || undefined}
            aria-describedby={mark === undefined ? undefined : `${id}-mark-${String(index)}`}
            tabIndex={many || index === stop ? 0 : -1}
            data-chosen={isChosen || undefined}
            data-mark={tone}
            data-dim={shown && mark === undefined ? '' : undefined}
            onFocus={() => {
              setReached(index)
            }}
            onClick={() => {
              if (!shown) onChoose(index)
            }}
            onKeyDown={(event) => {
              if (move(event, index)) return
              if (event.key === 'Enter' && !shown && isChosen) {
                event.preventDefault()
                onAnswer()
              }
            }}
          >
            {truefalse ? null : (
              <span className="qz-option-letter" aria-hidden="true">
                {mark === undefined ? (
                  letter(index)
                ) : tone === 'right' ? (
                  <Check data-pop="" />
                ) : (
                  <X data-pop="" />
                )}
              </span>
            )}
            {truefalse && tone !== undefined ? (
              <span className="qz-option-letter" aria-hidden="true">
                {tone === 'right' ? <Check data-pop="" /> : <X data-pop="" />}
              </span>
            ) : null}
            <span className="qz-option-text">
              <InlineMarkdown text={option} />
            </span>
            {/* Said as the card's description, so its name stays the option's own text. */}
            {mark === undefined ? null : (
              <span
                id={`${id}-mark-${String(index)}`}
                className="qz-option-mark"
                aria-hidden="true"
              >
                {MARK_TEXT[mark]}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
