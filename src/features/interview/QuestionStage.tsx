import { Check, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef } from 'react'
import { Button, InlineMarkdown } from '@/ui'
import { isTypingTarget } from '@/ui/typing'
import { isRight, type QuestionStage as Stage } from './engine/run'
import { OptionCards } from './OptionCards'
import { LANG_TEXT, SHAPE_TEXT, interviewStrings, letter } from './strings'
import { focusIsLost } from './focus'

const s = interviewStrings.run

/**
 * Whether a key press is the training's: pressed inside it, or on the page or pane holding it
 * (where the keyboard lands when a control goes away); never one another handler took, nor one
 * typed into a field, a dialog or a menu, nor Enter on a button or a link, which press it
 * themselves.
 */
export function trainingKey(root: HTMLElement | null, event: KeyboardEvent): boolean {
  if (root === null || event.defaultPrevented) return false
  if (event.altKey || event.ctrlKey || event.metaKey) return false
  const target = event.target
  if (!(target instanceof Element)) return false
  if (!root.contains(target)) {
    return target.contains(root) && target.querySelectorAll('.iv-run').length === 1
  }
  if (isTypingTarget(target)) return false
  return !(event.key === 'Enter' && target.closest('button, a[href]') !== null)
}

export interface QuestionStageProps {
  stage: Stage
  /** What the button after the answer leads to. */
  then: 'next' | 'challenge' | 'finish'
  /** Takes the keyboard to the statement when it shows (a new question). */
  focusStatement: boolean
  rootRef: React.RefObject<HTMLElement | null>
  onChoose: (index: number) => void
  onAnswer: () => void
  onNext: () => void
}

/** One question: its kind, the statement (and its code), the options as cards, the verdict. */
export function QuestionStage({
  stage,
  then,
  focusStatement,
  rootRef,
  onChoose,
  onAnswer,
  onNext,
}: QuestionStageProps) {
  const id = useId()
  const { question, chosen, answered } = stage
  const statementRef = useRef<HTMLParagraphElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const many = question.answer.length > 1
  const truefalse = question.shape === 'truefalse'

  useEffect(() => {
    if (focusStatement || focusIsLost(statementRef.current)) statementRef.current?.focus()
    // Only as it shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (answered) nextRef.current?.focus()
  }, [answered])

  const respond = useCallback(() => {
    if (!answered && chosen.length > 0) onAnswer()
  }, [answered, chosen.length, onAnswer])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!trainingKey(rootRef.current, event)) return
      if (event.key === 'Enter') {
        event.preventDefault()
        if (answered) onNext()
        else respond()
        return
      }
      if (answered) return
      const key = event.key.toLowerCase()
      const index = /^[1-9]$/u.test(key)
        ? Number(key) - 1
        : /^[a-j]$/u.test(key)
          ? key.charCodeAt(0) - 97
          : -1
      if (index < 0 || index >= question.options.length) return
      event.preventDefault()
      onChoose(index)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [answered, onChoose, onNext, question.options.length, respond, rootRef])

  const right = answered && isRight(question, chosen)
  const correction = truefalse
    ? s.statementIs((question.options[question.answer[0] ?? 0] ?? '').toLowerCase())
    : s.rightAnswer(question.answer.map((index) => letter(index)).join(', '))

  return (
    <form
      className="iv-question"
      data-panel-in="side"
      aria-labelledby={`${id}-q`}
      onSubmit={(event) => {
        event.preventDefault()
        if (answered) onNext()
        else respond()
      }}
    >
      <p className="iv-kind">
        <span className="iv-kind-shape">{SHAPE_TEXT[question.shape]}</span>
        <span className="iv-kind-topic">{question.topic}</span>
      </p>
      <p ref={statementRef} className="iv-question-text" id={`${id}-q`} tabIndex={-1}>
        <InlineMarkdown text={question.prompt} />
      </p>
      {question.code === undefined ? null : (
        <figure className="iv-snippet">
          <figcaption className="iv-snippet-lang">{LANG_TEXT[question.code.lang]}</figcaption>
          <pre className="iv-code" tabIndex={0}>
            <code>{question.code.text}</code>
          </pre>
        </figure>
      )}
      {many ? <p className="iv-many">{s.pickMany}</p> : null}
      <OptionCards
        question={question}
        chosen={chosen}
        shown={answered}
        truefalse={truefalse}
        labelledBy={`${id}-q`}
        onChoose={onChoose}
        onAnswer={respond}
      />

      <div aria-live="polite" className="iv-feedback-live">
        {answered ? (
          <div className="iv-feedback" data-tone={right ? 'positive' : 'negative'} data-panel-in="">
            <span className="iv-feedback-icon" aria-hidden="true">
              {right ? <Check data-pop="" /> : <X data-pop="" />}
            </span>
            <div className="iv-feedback-body">
              <p className="iv-verdict">{right ? s.right : `${s.wrong} ${correction}`}</p>
              {question.explanation === undefined ? null : (
                <p className="iv-explanation">
                  <InlineMarkdown text={question.explanation} />
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="iv-question-actions">
        {answered ? (
          <Button ref={nextRef} type="submit" variant="primary">
            {then === 'challenge' ? s.toChallenge : then === 'finish' ? s.finish : s.next}
          </Button>
        ) : (
          <Button type="submit" variant="primary" disabled={chosen.length === 0}>
            {s.answer}
          </Button>
        )}
      </div>
    </form>
  )
}
