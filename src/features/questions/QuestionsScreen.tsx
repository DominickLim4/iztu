import { Check, FilePlus2, FileUp, Search, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useState, type MouseEvent, type Ref } from 'react'
import { useIndexData } from '@/session'
import { Button, EmptyState, MenuItem, MoreMenu, Spinner } from '@/ui'
import { useEntrance } from '@/ui/motion'
import { affectsQuestions, type IndexedQuestionTopic, type VaultIndex } from '@/vault'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { pickQuestions } from './plan'
import { Practice } from './Practice'
import { TopicBar } from './ProgressTrack'
import { PracticePanel, type PanelSettings } from './PracticePanel'
import { isFinished, parseSavedPractice, startPractice, type PracticeState } from './session'
import type { QuestionsServices } from './services'
import { questionsStrings as text } from './strings'
import {
  buildTree,
  groupSelection,
  percentRight,
  shelves,
  toggleTopics,
  worstRecentTopic,
  type Shelf as ShelfData,
  type TreeNode,
} from './tree'
import './questions.css'

export interface QuestionsScreenProps {
  headingRef?: Ref<HTMLHeadingElement> | undefined
  services: QuestionsServices
}

const readBank = (index: VaultIndex) => index.contribution(QUESTIONS_BANK)

const DEFAULT_SETTINGS: PanelSettings = { mix: false, amount: 20, which: 'all', check: 'now' }

function withModifier(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey
}

/** The practice saved on this device: read once, then kept in step with what the screen does. */
function useSavedPractice(services: QuestionsServices) {
  const [saved, setSaved] = useState<PracticeState | null | undefined>(undefined)
  const { practice } = services
  useEffect(() => {
    let current = true
    practice.load().then(
      (value) => {
        if (!current) return
        const parsed = parseSavedPractice(value)
        setSaved(parsed !== null && !isFinished(parsed) ? parsed : null)
      },
      () => {
        if (current) setSaved(null)
      },
    )
    return () => {
      current = false
    }
  }, [practice])
  return [saved, setSaved] as const
}

/** Questões: the topics (mine and the courses'), their numbers, and the practice built from them. */
export function QuestionsScreen({ headingRef, services }: QuestionsScreenProps) {
  const bank = useIndexData(readBank, affectsQuestions)
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Set<string>>(() => new Set())
  const [panel, setPanel] = useState<'closed' | 'peek' | 'open' | 'focus'>('closed')
  const [settings, setSettings] = useState<PanelSettings>(DEFAULT_SETTINGS)
  const [running, setRunning] = useState<PracticeState | null>(null)
  const [saved, setSaved] = useSavedPractice(services)
  const searchId = useId()

  const topics = useMemo(() => (bank.status === 'ready' ? bank.value.topics : []), [bank])
  const tree = useMemo(() => buildTree(topics, query), [topics, query])
  const entrance = useEntrance(bank.status === 'ready')

  const start = useCallback(
    (state: PracticeState) => {
      setSaved(null)
      setRunning(state)
    },
    [setSaved],
  )

  const startChosen = () => {
    const items = pickQuestions(topics, { topics: [...chosen], ...settings }, Math.random)
    if (items.length === 0) return
    start(startPractice(items, settings.check, new Date()))
  }

  if (running !== null) {
    return (
      <div className="qz-screen" data-view="practice">
        <Practice
          key={running.startedAt}
          initial={running}
          services={services}
          headingRef={headingRef}
          onExit={() => {
            setRunning(null)
            // What was left of it is offered again ("Você parou na questão …").
            void services.practice.load().then((value) => {
              const parsed = parseSavedPractice(value)
              setSaved(parsed !== null && !isFinished(parsed) ? parsed : null)
            })
          }}
        />
      </div>
    )
  }

  const choose = (paths: readonly string[]) => {
    const next = toggleTopics(chosen, paths)
    setChosen(next)
    if (next.size > 0 && panel === 'closed') setPanel('peek')
  }

  const worst = worstRecentTopic(topics)
  const wrongCount = worst?.questions.filter((question) => question.state === 'wrong').length ?? 0

  return (
    <div
      className="qz-screen"
      data-panel={panel === 'closed' ? undefined : panel === 'peek' ? 'peek' : 'open'}
    >
      <div className="qz-bank">
        <header className="qz-head">
          <h1 ref={headingRef} tabIndex={-1} className="qz-title">
            {text.title}
          </h1>
          <div className="qz-head-actions">
            <Button
              variant={panel === 'closed' ? 'primary' : 'secondary'}
              aria-expanded={panel !== 'closed'}
              data-tour="questions-practice"
              onClick={() => {
                setPanel(panel === 'closed' ? 'focus' : 'closed')
              }}
            >
              {text.practice}
            </Button>
            <MoreMenu label={text.more} data-tour="questions-more">
              <MenuItem
                icon={<FilePlus2 aria-hidden="true" />}
                onSelect={() => {
                  services.newTopic()
                }}
              >
                {text.newTopic}
              </MenuItem>
              <MenuItem
                icon={<FileUp aria-hidden="true" />}
                onSelect={() => {
                  services.importQuestions('paste')
                }}
              >
                {text.importQuestions}
              </MenuItem>
              <MenuItem
                icon={<Sparkles aria-hidden="true" />}
                onSelect={() => {
                  services.importQuestions('generate')
                }}
              >
                {text.generate}
              </MenuItem>
            </MoreMenu>
          </div>
        </header>

        {saved !== null && saved !== undefined ? (
          <p className="qz-resume" role="status">
            <span>{text.resumeSession(saved.at + 1, saved.items.length)}</span>
            <Button
              size="sm"
              onClick={() => {
                start(saved)
              }}
            >
              {text.continue}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSaved(null)
                void services.practice.clear().catch(() => undefined)
              }}
            >
              {text.discard}
            </Button>
          </p>
        ) : worst !== null && wrongCount > 0 ? (
          <p className="qz-resume">
            <span>{text.resumeWrong(wrongCount, worst.title)}</span>
            <Button
              size="sm"
              onClick={() => {
                const items = pickQuestions(
                  topics,
                  { topics: [worst.path], mix: false, amount: 'all', which: 'wrong' },
                  Math.random,
                )
                if (items.length > 0) start(startPractice(items, 'now', new Date()))
              }}
            >
              {text.redo}
            </Button>
          </p>
        ) : null}

        {bank.status === 'loading' ? (
          <p className="qz-state" role="status">
            <Spinner size={14} label={null} />
            {text.loading}
          </p>
        ) : bank.status === 'error' ? (
          <p className="qz-state" role="alert">
            {text.loadError}
          </p>
        ) : topics.length === 0 ? (
          <EmptyState
            data-tour="questions-tree"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  services.newTopic()
                }}
              >
                {text.newTopic}
              </Button>
            }
          >
            {text.empty}
          </EmptyState>
        ) : (
          <>
            <div className="qz-search">
              <Search className="qz-search-icon" aria-hidden="true" />
              <label htmlFor={searchId} className="ui-visually-hidden">
                {text.searchLabel}
              </label>
              <input
                id={searchId}
                type="search"
                className="ui-input qz-search-input"
                placeholder={text.searchPlaceholder}
                autoComplete="off"
                value={query}
                onChange={(event) => {
                  setQuery(event.currentTarget.value)
                }}
              />
            </div>
            <div className="qz-tree" data-tour="questions-tree">
              {tree.own.length === 0 && tree.course.length === 0 ? (
                <p className="qz-state">{text.searchEmpty(query.trim())}</p>
              ) : null}
              {query.trim() === '' || tree.own.length > 0 ? (
                <TreeSection
                  title={text.mine}
                  nodes={tree.own}
                  chosen={chosen}
                  empty={text.mineEmpty}
                  stagger={entrance}
                  services={services}
                  onChoose={choose}
                />
              ) : null}
              {tree.course.length > 0 ? (
                <TreeSection
                  title={text.fromCourses}
                  nodes={tree.course}
                  chosen={chosen}
                  stagger={entrance}
                  services={services}
                  onChoose={choose}
                />
              ) : null}
            </div>
          </>
        )}
      </div>

      {panel === 'closed' ? null : (
        <PracticePanel
          topics={topics}
          chosen={chosen}
          settings={settings}
          onSettings={setSettings}
          onClear={() => {
            setChosen(new Set())
          }}
          onStart={startChosen}
          onClose={() => {
            setPanel('closed')
          }}
          focusOnOpen={panel === 'focus'}
          peek={panel === 'peek'}
          onExpand={() => {
            setPanel('focus')
          }}
        />
      )}
    </div>
  )
}

interface SectionProps {
  title: string
  nodes: TreeNode[]
  chosen: ReadonlySet<string>
  empty?: string
  stagger: boolean
  services: QuestionsServices
  onChoose: (paths: readonly string[]) => void
}

/** A section (mine, the courses'): its shelves of topic cards, one per group. */
function TreeSection({ title, nodes, chosen, empty, stagger, services, onChoose }: SectionProps) {
  const id = useId()
  const list = shelves(nodes)
  return (
    <section className="qz-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="qz-section-title">
        {title}
      </h2>
      {list.length === 0 ? (
        <p className="qz-quiet">{empty}</p>
      ) : (
        list.map((shelf) => (
          <Shelf
            key={shelf.key}
            shelf={shelf}
            section={title}
            chosen={chosen}
            stagger={stagger}
            services={services}
            onChoose={onChoose}
          />
        ))
      )}
    </section>
  )
}

function Shelf({
  shelf,
  section,
  chosen,
  stagger,
  services,
  onChoose,
}: {
  shelf: ShelfData
  section: string
  chosen: ReadonlySet<string>
  stagger: boolean
  services: QuestionsServices
  onChoose: (paths: readonly string[]) => void
}) {
  const id = useId()
  const name = shelf.names.join(' › ')
  const all = groupSelection(shelf.paths, chosen) === 'all'
  const titled = name !== ''
  return (
    <div
      className="qz-shelf"
      role={titled ? 'group' : undefined}
      aria-labelledby={titled ? `${id}-name` : undefined}
    >
      {titled || shelf.topics.length > 1 ? (
        <div className="qz-shelf-head">
          {titled ? (
            <h3 id={`${id}-name`} className="qz-shelf-name">
              {name}
            </h3>
          ) : null}
          {shelf.topics.length > 1 ? (
            <Button
              size="sm"
              variant="ghost"
              className="qz-shelf-all"
              aria-label={
                all ? text.clearAllOf(name || section) : text.chooseAllOf(name || section)
              }
              onClick={() => {
                onChoose(shelf.paths)
              }}
            >
              {all ? text.clearAll : text.chooseAll}
            </Button>
          ) : null}
        </div>
      ) : null}
      <ul className="qz-tiles" data-stagger={stagger ? '' : undefined}>
        {shelf.topics.map((topic) => (
          <TopicTile
            key={topic.path}
            topic={topic}
            chosen={chosen.has(topic.path)}
            services={services}
            onChoose={onChoose}
          />
        ))}
      </ul>
    </div>
  )
}

/**
 * A topic as a card: the card is the choice (a checkbox the size of the card), its name the way in
 * (a link above the choice), and its bar what was done of it: right, wrong, not yet.
 */
function TopicTile({
  topic,
  chosen,
  services,
  onChoose,
}: {
  topic: IndexedQuestionTopic
  chosen: boolean
  services: QuestionsServices
  onChoose: (paths: readonly string[]) => void
}) {
  const percent = percentRight(topic)
  return (
    <li className="qz-tile ui-lift" data-chosen={chosen || undefined}>
      <input
        type="checkbox"
        className="qz-tile-choose"
        aria-label={text.chooseTopic(topic.title)}
        checked={chosen}
        onChange={() => {
          onChoose([topic.path])
        }}
      />
      <span className="qz-tile-mark" aria-hidden="true">
        {chosen ? <Check data-pop="" /> : null}
      </span>
      <a
        className="qz-tile-name"
        href={services.topicHref(topic.path)}
        onClick={(event) => {
          event.preventDefault()
          services.openTopic(topic.path, withModifier(event))
        }}
      >
        {topic.title}
      </a>
      <TopicBar counts={topic} />
      <span className="qz-tile-numbers">
        <span className="qz-tile-done">{text.done(topic.answered, topic.total)}</span>
        <span className="qz-tile-percent">
          <span aria-hidden="true">{text.stats.percent(percent)}</span>
          <span className="ui-visually-hidden">{text.stats.percentLabel(percent)}</span>
        </span>
      </span>
      {topic.broken.length > 0 ? (
        <a
          className="qz-tile-problems"
          href={services.topicHref(topic.path)}
          onClick={(event) => {
            event.preventDefault()
            services.openTopic(topic.path, withModifier(event))
          }}
        >
          {text.stats.problems(topic.broken.length)}
        </a>
      ) : null}
    </li>
  )
}
