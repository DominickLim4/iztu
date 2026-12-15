import { Check, Clock, RotateCcw, X } from 'lucide-react'
import { useId, type Ref } from 'react'
import { useIndexData } from '@/session'
import { Button, SegmentedControl, Spinner } from '@/ui'
import { Switch } from '@/ui/Switch'
import type { VaultIndex } from '@/vault'
import type { InterviewSession } from '@/vault/contrib/interview-format'
import { INTERVIEW_HISTORY, INTERVIEW_MISSED } from '@/vault/contrib/interview-queries'
import { trainingSize } from './engine/draw'
import { timeLimit } from './engine/run'
import type { InterviewDifficulty, InterviewLang, TrainingChoice } from './engine/types'
import { vaultProblemRefs, vaultQuestionRefs } from './sources'
import { DIFFICULTY_TEXT, LANG_TEXT, interviewStrings } from './strings'
import { durationText } from './time'

const t = interviewStrings.setup
const h = interviewStrings.history
const v = interviewStrings.revisit

const DIFFICULTIES: readonly { value: InterviewDifficulty; label: string }[] = (
  ['easy', 'medium', 'hard'] as const
).map((value) => ({ value, label: DIFFICULTY_TEXT[value] }))

const LANGS: readonly { value: InterviewLang; label: string }[] = (['js', 'ts', 'py'] as const).map(
  (value) => ({ value, label: LANG_TEXT[value] }),
)

/** Trainings listed in the history. */
const HISTORY_SHOWN = 8

const readHistory = (index: VaultIndex) => index.contribution(INTERVIEW_HISTORY)
const readMisses = (index: VaultIndex) => index.contribution(INTERVIEW_MISSED)
const readVaultCounts = async (index: VaultIndex) => {
  const [questions, problems] = await Promise.all([
    vaultQuestionRefs(index),
    vaultProblemRefs(index),
  ])
  return { questions: questions.length, problems: problems.length }
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export interface SetupProps {
  choice: TrainingChoice
  onChoice: (choice: TrainingChoice) => void
  preparing: boolean
  failed: boolean
  onStart: () => void
  onReview: () => void
  headingRef?: Ref<HTMLHeadingElement> | undefined
}

/**
 * The first screen: the choices of a new training with the time it will have, the questions to
 * review, and the trainings done.
 */
export function Setup({
  choice,
  onChoice,
  preparing,
  failed,
  onStart,
  onReview,
  headingRef,
}: SetupProps) {
  const id = useId()
  const counts = useIndexData(readVaultCounts)
  const misses = useIndexData(readMisses)
  const size = trainingSize(choice.size)
  const minutes = Math.round(timeLimit(choice.difficulty, size, true) / 60_000)
  const vault = counts.status === 'ready' ? counts.value : null
  const set = (patch: Partial<TrainingChoice>) => {
    onChoice({ ...choice, ...patch })
  }
  const missCount = misses.status === 'ready' ? misses.value.length : 0

  return (
    <div className="iv-setup">
      <header className="iv-head" data-rise="">
        <h1 ref={headingRef} tabIndex={-1} className="iv-title">
          {interviewStrings.title}
        </h1>
        <p className="iv-lead">{interviewStrings.lead}</p>
      </header>

      <div className="iv-setup-columns">
        <form
          className="iv-card iv-choose"
          data-tour="interview-choose"
          data-rise=""
          aria-labelledby={`${id}-new`}
          onSubmit={(event) => {
            event.preventDefault()
            if (!preparing) onStart()
          }}
        >
          <h2 id={`${id}-new`} className="iv-section-title">
            {t.heading}
          </h2>
          <div className="iv-field">
            <span className="iv-field-label" aria-hidden="true">
              {t.difficulty}
            </span>
            <SegmentedControl
              label={t.difficulty}
              value={choice.difficulty}
              options={DIFFICULTIES}
              onValueChange={(difficulty) => {
                set({ difficulty })
              }}
            />
          </div>
          <div className="iv-field">
            <span className="iv-field-label" aria-hidden="true">
              {t.lang}
            </span>
            <SegmentedControl
              label={t.lang}
              value={choice.lang}
              options={LANGS}
              onValueChange={(lang) => {
                set({ lang })
              }}
            />
          </div>
          <div className="iv-field">
            <div className="iv-field-label">
              <label htmlFor={`${id}-size`}>{t.size}</label>
              <output className="iv-size-value" htmlFor={`${id}-size`} aria-hidden="true">
                {t.sizeValue(size)}
              </output>
            </div>
            <input
              id={`${id}-size`}
              className="iv-size"
              type="range"
              min={3}
              max={10}
              step={1}
              value={size}
              aria-describedby={`${id}-size-hint`}
              aria-valuetext={t.sizeValue(size)}
              onChange={(event) => {
                set({ size: trainingSize(Number(event.target.value)) })
              }}
            />
            <p id={`${id}-size-hint`} className="iv-quiet">
              {t.sizeHint}
            </p>
          </div>

          <fieldset className="iv-field iv-vault" data-tour="interview-vault">
            <legend className="iv-field-label">{t.fromVault}</legend>
            <Switch
              checked={choice.vaultQuestions && (vault?.questions ?? 0) > 0}
              disabled={vault === null || vault.questions === 0}
              onCheckedChange={(vaultQuestions) => {
                set({ vaultQuestions })
              }}
              label={t.vaultQuestions}
              description={vault === null ? '…' : t.vaultQuestionsHint(vault.questions)}
            />
            <Switch
              checked={choice.vaultProblems && (vault?.problems ?? 0) > 0}
              disabled={vault === null || vault.problems === 0}
              onCheckedChange={(vaultProblems) => {
                set({ vaultProblems })
              }}
              label={t.vaultProblems}
              description={vault === null ? '…' : t.vaultProblemsHint(vault.problems)}
            />
          </fieldset>

          <div className="iv-plan">
            <p className="iv-plan-text">
              <Clock aria-hidden="true" />
              {t.plan(size, minutes)}
            </p>
            <Button type="submit" variant="primary" busy={preparing}>
              {preparing ? t.preparing : t.start}
            </Button>
          </div>
          {failed ? (
            <p className="iv-error" role="alert">
              {t.failed}
            </p>
          ) : null}
        </form>

        <aside className="iv-side" data-tour="interview-history">
          <section className="iv-card iv-revisit" data-rise="" aria-labelledby={`${id}-revisit`}>
            <h2 id={`${id}-revisit`} className="iv-section-title">
              {v.heading}
            </h2>
            <p className="iv-quiet">{missCount === 0 ? v.nothing : v.count(missCount)}</p>
            {missCount === 0 ? null : (
              <Button icon={<RotateCcw />} onClick={onReview} disabled={preparing}>
                {v.start}
              </Button>
            )}
          </section>
          <History />
        </aside>
      </div>
    </div>
  )
}

function History() {
  const id = useId()
  const history = useIndexData(readHistory)
  return (
    <section className="iv-card iv-history" data-rise="" aria-labelledby={`${id}-history`}>
      <h2 id={`${id}-history`} className="iv-section-title">
        {h.heading}
      </h2>
      {history.status === 'loading' ? (
        <p className="iv-state" role="status">
          <Spinner size={14} label={null} />
          {h.loading}
        </p>
      ) : history.status === 'error' ? (
        <p className="iv-error">{h.failed}</p>
      ) : history.value.length === 0 ? (
        <p className="iv-quiet">{h.empty}</p>
      ) : (
        <ol className="iv-history-list" data-stagger="">
          {history.value.slice(0, HISTORY_SHOWN).map((item) => (
            <HistoryLine key={item.event} item={item} />
          ))}
        </ol>
      )}
    </section>
  )
}

function HistoryLine({ item }: { item: InterviewSession }) {
  const answered = item.questions.filter((question) => question.right !== null)
  const right = answered.filter((question) => question.right === true).length
  const total = item.questions.length
  const good = total > 0 && right / total >= 0.7
  return (
    <li className="iv-history-item">
      <span className="iv-history-mark" data-tone={good ? 'right' : 'wrong'} aria-hidden="true">
        {good ? <Check /> : <X />}
      </span>
      <span className="iv-history-body">
        <span className="iv-history-title">
          {item.mode === 'review'
            ? h.review
            : `${DIFFICULTY_TEXT[item.difficulty]} · ${LANG_TEXT[item.lang]}`}
        </span>
        <span className="iv-quiet">
          <time dateTime={item.startedAt}>{dateFormat.format(new Date(item.startedAt))}</time>
          {' · '}
          {durationText(item.spentMs)}
          {item.ended === 'time' ? ` · ${h.byTime}` : ''}
        </span>
      </span>
      <span className="iv-history-score">
        <span aria-hidden="true">{h.score(right, total)}</span>
        <span className="ui-visually-hidden">{h.scoreLabel(right, total)}</span>
        {item.challenge === null ? null : (
          <span className="iv-quiet">
            <span aria-hidden="true">
              {h.challenge(item.challenge.passed, item.challenge.total)}
            </span>
            <span className="ui-visually-hidden">
              {h.challengeLabel(item.challenge.passed, item.challenge.total)}
            </span>
          </span>
        )}
      </span>
    </li>
  )
}
