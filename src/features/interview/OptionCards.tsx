import { Check, X } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { InlineMarkdown } from '@/ui'
import type { TrainingQuestion } from './engine/types'
import { interviewStrings, letter } from './strings'

// The options of a question as cards, the design of Questões' practice (M4) copied into this
// module (a module never imports another): the whole card is the target, the verdict shows on the
// cards themselves, in words as well as colour.

const s = interviewStrings.run

type OptionMark = 'right' | 'right-chosen' | 'wrong-chosen'

const MARK_TEXT: Record<OptionMark, string> = {
  right: s.markRight,
  'right-chosen': s.markRightChosen,
  'wrong-chosen': s.markWrongChosen,
}

function optionMark(
  question: TrainingQuestion,
  chosen: readonly number[],
  index: number,
): OptionMark | undefined {
  const isAnswer = question.answer.includes(index)
  const isChosen = chosen.includes(index)
  if (isAnswer) return isChosen ? 'right-chosen' : 'right'
  return isChosen ? 'wrong-chosen' : undefined
}

export interface OptionCardsProps {
  question: TrainingQuestion
  chosen: readonly number[]
  /** Whether the answer is out: the cards stop choosing and show right and wrong. */
  shown: boolean
  /** Verdadeiro ou falso: two big cards without letters. */
  truefalse: boolean
  labelledBy: string
  onChoose: (index: number) => void
  /** Enter on a card already chosen answers. */
  onAnswer: () => void
}

/**
 * One right option makes a radio group with one tab stop (the chosen card, or the first); several
 * make a group of checkboxes, each a tab stop. The arrows move between the cards, Space or Enter
 * chooses, Enter on a chosen card answers. Once the answer is out the cards stay readable but
 * choose nothing.
 */
export function OptionCards({
  question,
  chosen,
  shown,
  truefalse,
  labelledBy,
  onChoose,
  onAnswer,
}: OptionCardsProps) {
  const many = question.answer.length > 1
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const count = question.options.length
  const [reached, setReached] = useState<number | null>(null)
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
    listRef.current?.querySelectorAll<HTMLButtonElement>('.iv-option')[to]?.focus()
    return true
  }

  return (
    <div
      ref={listRef}
      className="iv-options"
      data-kind={truefalse ? 'truefalse' : 'choice'}
      role={many ? 'group' : 'radiogroup'}
      aria-labelledby={labelledBy}
    >
      {question.options.map((option, index) => {
        const isChosen = chosen.includes(index)
        const mark = shown ? optionMark(question, chosen, index) : undefined
        const tone = mark === undefined ? undefined : mark === 'wrong-chosen' ? 'wrong' : 'right'
        return (
          <button
            key={index}
            type="button"
            className="iv-option ui-press"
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
            {truefalse && tone === undefined ? null : (
              <span className="iv-option-letter" aria-hidden="true">
                {tone === undefined ? (
                  letter(index)
                ) : tone === 'right' ? (
                  <Check data-pop="" />
                ) : (
                  <X data-pop="" />
                )}
              </span>
            )}
            <span className="iv-option-text">
              <InlineMarkdown text={option} />
            </span>
            {mark === undefined ? null : (
              <span
                id={`${id}-mark-${String(index)}`}
                className="iv-option-mark"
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
