import { Check, Library } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button, Dialog, DialogContent, Spinner } from '@/ui'
import { Field } from '@/ui/Guide'
import type { GuideFile } from '@/vault/sources'
import {
  linkInputProblems,
  SOURCE_ICONS,
  SOURCE_LIMITS,
  SOURCE_MARKERS,
  type SourceIcon,
  type SourceLink,
} from '@/vault/sources-format'
import type { SeedGuide } from '@/vault/sources'
import type { StudyField } from '@/vault/study-field'
import { acervoState, type Acervo } from '@/features/sources/acervos'
import { groupOf, SOURCE_GROUPS, type SourceGroupId } from '@/features/sources/groups'
import { sourcesStrings } from '@/features/sources/strings'
import { GUIDE_ICON_NAMES, GUIDE_ICONS } from './icons'
import { markerLabel } from './LinkRow'

type LinkFields = Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>

/** What the link dialog writes: the link, the guide it goes to and the section there. */
export interface LinkChoice {
  link: LinkFields
  guide: GuideFile
  section: string | null
}

const NEW_SECTION = '\u0000new'
const NO_SECTION = '\u0000none'

/**
 * "Adicionar link" and "Editar link": the name, the address (http or https only), what it is for,
 * the markers, and where it goes (the guide, chosen when adding from the page of every guide, and
 * the section, an existing one or a new one). Mount it to open it; it closes itself when written.
 */
export function LinkDialog({
  guides,
  initial,
  onClose,
  onSubmit,
}: {
  guides: readonly GuideFile[]
  initial: { guide: GuideFile | null; section: string | null; link?: LinkFields }
  onClose: () => void
  /** Rejects when it could not be written: the dialog stays open and says so. */
  onSubmit: (choice: LinkChoice) => Promise<void>
}) {
  const text = sourcesStrings.linkDialog
  const editing = initial.link !== undefined
  const [name, setName] = useState(initial.link?.name ?? '')
  const [url, setUrl] = useState(initial.link?.url ?? '')
  const [about, setAbout] = useState(initial.link?.about ?? '')
  const [markers, setMarkers] = useState<string[]>([...(initial.link?.markers ?? [])])
  const [guidePath, setGuidePath] = useState(initial.guide?.path ?? guides[0]?.path ?? '')
  const guide = guides.find((each) => each.path === guidePath) ?? null
  const sections = (guide?.guide.sections ?? [])
    .map((section) => section.title)
    .filter((title): title is string => title !== null)
  const [section, setSection] = useState<string>(
    initial.section ?? (initial.guide === null ? (sections[0] ?? NO_SECTION) : NO_SECTION),
  )
  const [newSection, setNewSection] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const urlRef = useRef<HTMLInputElement>(null)

  const problems = linkInputProblems({ name, url, about })
  const nameError = tried && problems.includes('name') ? text.nameMissing : null
  const urlError = tried && problems.includes('url') ? text.urlInvalid : null
  // Markers the person had that the app does not offer stay, shown after the known ones.
  const offered = [
    ...SOURCE_MARKERS,
    ...markers.filter((m) => !(SOURCE_MARKERS as readonly string[]).includes(m)),
  ]

  const submit = () => {
    if (busy) return
    setTried(true)
    if (problems.length > 0) {
      ;(problems[0] === 'name' ? nameRef : urlRef).current?.focus()
      return
    }
    if (guide === null) return
    const chosen =
      section === NEW_SECTION
        ? newSection.trim() === ''
          ? null
          : newSection.trim()
        : section === NO_SECTION
          ? null
          : section
    setBusy(true)
    setFailure(null)
    onSubmit({
      link: { name: name.trim(), url: url.trim(), about: about.trim(), markers },
      guide,
      section: chosen,
    }).then(
      () => {
        setBusy(false)
        onClose()
      },
      () => {
        setBusy(false)
        setFailure(text.failed)
      },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        title={editing ? text.editTitle : text.addTitle}
        description={text.description}
        className="src-dialog"
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {text.cancel}
            </Button>
            <Button variant="primary" busy={busy} disabled={guide === null} onClick={submit}>
              {editing ? text.save : text.add}
            </Button>
          </>
        }
      >
        {guides.length === 0 ? (
          <p className="ui-field-error" role="alert">
            {text.noGuides}
          </p>
        ) : null}
        <form
          className="src-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
            event.preventDefault()
            submit()
          }}
        >
          <Field label={text.url} hint={text.urlHint} error={urlError}>
            {(control) => (
              <input
                {...control}
                ref={urlRef}
                name="url"
                className="ui-input"
                type="url"
                inputMode="url"
                value={url}
                maxLength={2048}
                autoComplete="off"
                spellCheck={false}
                placeholder="https://…"
                onChange={(event) => {
                  setUrl(event.target.value)
                  setFailure(null)
                }}
              />
            )}
          </Field>
          <Field label={text.name} hint={text.nameHint} error={nameError}>
            {(control) => (
              <input
                {...control}
                ref={nameRef}
                name="name"
                className="ui-input"
                value={name}
                maxLength={SOURCE_LIMITS.maxName}
                autoComplete="off"
                onChange={(event) => {
                  setName(event.target.value)
                  setFailure(null)
                }}
              />
            )}
          </Field>
          <Field label={text.about} hint={text.aboutHint} optional>
            {(control) => (
              <textarea
                {...control}
                name="about"
                className="ui-input src-textarea"
                rows={3}
                value={about}
                maxLength={SOURCE_LIMITS.maxAbout}
                onChange={(event) => {
                  setAbout(event.target.value)
                }}
              />
            )}
          </Field>
          <fieldset className="src-fieldset">
            <legend className="ui-field-label">{text.markers}</legend>
            <div className="src-filters">
              {offered.map((marker) => (
                <button
                  key={marker}
                  type="button"
                  className="src-filter"
                  aria-pressed={markers.includes(marker)}
                  onClick={() => {
                    setMarkers((current) =>
                      current.includes(marker)
                        ? current.filter((each) => each !== marker)
                        : [...current, marker],
                    )
                  }}
                >
                  {markerLabel(marker)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="src-form-row">
            {initial.guide === null || editing ? (
              <Field label={text.guide}>
                {(control) => (
                  <select
                    {...control}
                    className="ui-input"
                    value={guidePath}
                    disabled={editing}
                    onChange={(event) => {
                      setGuidePath(event.target.value)
                      setSection(NO_SECTION)
                    }}
                  >
                    {guides.map((each) => (
                      <option key={each.path} value={each.path}>
                        {each.guide.title}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ) : null}
            <Field label={text.section}>
              {(control) => (
                <select
                  {...control}
                  className="ui-input"
                  value={section}
                  onChange={(event) => {
                    setSection(event.target.value)
                  }}
                >
                  <option value={NO_SECTION}>{text.sectionNone}</option>
                  {sections.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                  <option value={NEW_SECTION}>{text.sectionNew}</option>
                </select>
              )}
            </Field>
          </div>
          {section === NEW_SECTION ? (
            <Field label={text.sectionNewLabel}>
              {(control) => (
                <input
                  {...control}
                  className="ui-input"
                  value={newSection}
                  maxLength={120}
                  autoComplete="off"
                  onChange={(event) => {
                    setNewSection(event.target.value)
                  }}
                />
              )}
            </Field>
          ) : null}
          {failure === null ? null : (
            <p className="ui-field-error" role="alert">
              {failure}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** What the guide dialog writes. */
export interface GuideChoice {
  title: string
  about: string
  icon: SourceIcon
  tags: string[]
  /**
   * The group chosen, null for "Outras"; absent when editing and the choice is the one the dialog
   * opened with, so the file's own `group:` line (whatever it holds) stays as it is.
   */
  group?: SourceGroupId | null
}

const NO_GROUP = ''

/**
 * "Nova categoria" and "Editar categoria": its name, its theme group, a line of what it is, its
 * icon and tags. The group shown first is the one the page shows it in (its own, or the one the
 * collection gives it); saving writes the one chosen.
 */
export function GuideDialog({
  initial,
  onClose,
  onSubmit,
}: {
  initial: GuideFile | null
  onClose: () => void
  onSubmit: (choice: GuideChoice) => Promise<void>
}) {
  const text = sourcesStrings.guideDialog
  const [title, setTitle] = useState(initial?.guide.title ?? '')
  const [about, setAbout] = useState(initial?.guide.about ?? '')
  const [tags, setTags] = useState((initial?.guide.tags ?? []).join(', '))
  const [icon, setIcon] = useState<SourceIcon>(initial?.guide.icon ?? 'library')
  const shownGroup: SourceGroupId | null = initial === null ? null : groupOf(initial)
  const [group, setGroup] = useState<string>(shownGroup ?? NO_GROUP)
  // Editing writes the group only when another one is chosen; a new category always says its own.
  const sendsGroup = initial === null || group !== (shownGroup ?? NO_GROUP)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const titleError = tried && title.trim() === '' ? text.titleMissing : null

  const submit = () => {
    if (busy) return
    setTried(true)
    if (title.trim() === '') {
      titleRef.current?.focus()
      return
    }
    setBusy(true)
    setFailure(null)
    onSubmit({
      title: title.trim(),
      about: about.trim(),
      icon,
      tags: tags
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag !== ''),
      ...(sendsGroup ? { group: group === NO_GROUP ? null : (group as SourceGroupId) } : {}),
    }).then(
      () => {
        setBusy(false)
        onClose()
      },
      () => {
        setBusy(false)
        setFailure(text.failed)
      },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        title={initial === null ? text.newTitle : text.editTitle}
        description={text.description}
        className="src-dialog"
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {text.cancel}
            </Button>
            <Button variant="primary" busy={busy} onClick={submit}>
              {initial === null ? text.create : text.save}
            </Button>
          </>
        }
      >
        <form
          className="src-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
            if (event.target.type === 'radio') return
            event.preventDefault()
            submit()
          }}
        >
          <Field label={text.title} hint={text.titleHint} error={titleError}>
            {(control) => (
              <input
                {...control}
                ref={titleRef}
                className="ui-input"
                value={title}
                maxLength={SOURCE_LIMITS.maxTitle}
                autoComplete="off"
                onChange={(event) => {
                  setTitle(event.target.value)
                  setFailure(null)
                }}
              />
            )}
          </Field>
          <Field label={text.group} hint={text.groupHint}>
            {(control) => (
              <select
                {...control}
                className="ui-input"
                value={group}
                onChange={(event) => {
                  setGroup(event.target.value)
                }}
              >
                {SOURCE_GROUPS.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.label}
                  </option>
                ))}
                <option value={NO_GROUP}>{text.groupOthers}</option>
              </select>
            )}
          </Field>
          <Field label={text.about} optional>
            {(control) => (
              <textarea
                {...control}
                className="ui-input src-textarea"
                rows={2}
                value={about}
                maxLength={SOURCE_LIMITS.maxGuideAbout}
                onChange={(event) => {
                  setAbout(event.target.value)
                }}
              />
            )}
          </Field>
          <Field label={text.tags} hint={text.tagsHint} optional>
            {(control) => (
              <input
                {...control}
                className="ui-input"
                value={tags}
                autoComplete="off"
                placeholder="python, linguagens"
                onChange={(event) => {
                  setTags(event.target.value)
                }}
              />
            )}
          </Field>
          <fieldset className="src-fieldset">
            <legend className="ui-field-label">{text.icon}</legend>
            <div className="src-icons">
              {SOURCE_ICONS.map((name) => {
                const Icon = GUIDE_ICONS[name]
                return (
                  <label key={name} className="src-icon-choice">
                    <input
                      type="radio"
                      name="guide-icon"
                      className="ui-visually-hidden"
                      value={name}
                      checked={icon === name}
                      aria-label={text.iconNamed(GUIDE_ICON_NAMES[name])}
                      onChange={() => {
                        setIcon(name)
                      }}
                    />
                    <Icon aria-hidden="true" />
                  </label>
                )
              })}
            </div>
          </fieldset>
          {failure === null ? null : (
            <p className="ui-field-error" role="alert">
              {failure}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Mover para…": another guide for a link. */
export function MoveDialog({
  name,
  guides,
  onClose,
  onSubmit,
}: {
  name: string
  guides: readonly GuideFile[]
  onClose: () => void
  onSubmit: (guide: GuideFile) => Promise<void>
}) {
  const text = sourcesStrings.moveDialog
  const [path, setPath] = useState(guides[0]?.path ?? '')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const target = guides.find((guide) => guide.path === path) ?? null
  const submit = () => {
    if (busy || target === null) return
    setBusy(true)
    onSubmit(target).then(
      () => {
        setBusy(false)
        onClose()
      },
      () => {
        setBusy(false)
        setFailure(sourcesStrings.linkDialog.failed)
      },
    )
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        title={text.title(name)}
        description={text.description}
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {sourcesStrings.linkDialog.cancel}
            </Button>
            <Button variant="primary" busy={busy} disabled={target === null} onClick={submit}>
              {text.move}
            </Button>
          </>
        }
      >
        <form
          className="src-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <Field label={sourcesStrings.linkDialog.guide}>
            {(control) => (
              <select
                {...control}
                className="ui-input"
                value={path}
                onChange={(event) => {
                  setPath(event.target.value)
                }}
              >
                {guides.map((guide) => (
                  <option key={guide.path} value={guide.path}>
                    {guide.guide.title}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {failure === null ? null : (
            <p className="ui-field-error" role="alert">
              {failure}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The Acervos panel: the ready-made collections, each with what it is, how big, and what adding it
 * does now: "Adicionar", "Adicionado" or "Adicionar o que falta (N)" when some of its categories
 * are already in fontes/ (`taken`: every file there). The one the opening's answer points to says
 * so. Each collection's categories are read when the panel opens.
 */
export function AcervosDialog({
  acervos,
  taken,
  field,
  adding,
  onAdd,
  onClose,
}: {
  acervos: readonly Acervo[]
  taken: readonly string[]
  /** What the person said they study in the opening, when read. */
  field: StudyField | null
  /** The id of the collection being added now. */
  adding: string | null
  onAdd: (acervo: Acervo) => void
  onClose: () => void
}) {
  const text = sourcesStrings.acervos
  const [loaded, setLoaded] = useState<
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; seeds: Map<string, readonly SeedGuide[]> }
  >({ status: 'loading' })
  useEffect(() => {
    let live = true
    Promise.all(
      acervos.map(async (acervo) => [acervo.id, await acervo.categories()] as const),
    ).then(
      (entries) => {
        if (live) setLoaded({ status: 'ready', seeds: new Map(entries) })
      },
      () => {
        if (live) setLoaded({ status: 'error' })
      },
    )
    return () => {
      live = false
    }
  }, [acervos])

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        title={text.title}
        description={text.description}
        className="src-dialog src-acervos-dialog"
      >
        {loaded.status === 'loading' ? (
          <p className="src-state" role="status">
            <Spinner size={14} label={null} />
            {text.loading}
          </p>
        ) : loaded.status === 'error' ? (
          <p className="ui-field-error" role="alert">
            {text.failed}
          </p>
        ) : (
          <ul className="src-acervos">
            {acervos.map((acervo) => (
              <AcervoItem
                key={acervo.id}
                acervo={acervo}
                seeds={loaded.seeds.get(acervo.id) ?? []}
                taken={taken}
                suggested={field !== null && acervo.suggestedFor === field}
                busy={adding === acervo.id}
                blocked={adding !== null && adding !== acervo.id}
                onAdd={() => {
                  onAdd(acervo)
                }}
              />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

function AcervoItem({
  acervo,
  seeds,
  taken,
  suggested,
  busy,
  blocked,
  onAdd,
}: {
  acervo: Acervo
  seeds: readonly SeedGuide[]
  taken: readonly string[]
  suggested: boolean
  busy: boolean
  blocked: boolean
  onAdd: () => void
}) {
  const text = sourcesStrings.acervos
  const titleId = useId()
  const state = acervoState(seeds, taken)
  return (
    <li className="src-acervo" aria-labelledby={titleId}>
      <span className="src-acervo-icon" aria-hidden="true">
        <Library />
      </span>
      <div className="src-acervo-main">
        <h3 id={titleId} className="src-acervo-title">
          {acervo.name}
        </h3>
        {suggested ? <p className="src-acervo-suggested">{text.suggested}</p> : null}
        <p className="src-acervo-about">{acervo.description}</p>
        <p className="src-acervo-size">{text.size(state.categories, state.links)}</p>
        {state.status === 'partial' ? (
          <p className="src-acervo-note">{text.partial(state.missing)}</p>
        ) : state.status === 'added' ? (
          <p className="src-acervo-note">{text.addedHint}</p>
        ) : null}
      </div>
      <div className="src-acervo-action">
        {state.status === 'added' ? (
          <p className="src-acervo-done">
            <Check aria-hidden="true" />
            {text.added}
          </p>
        ) : (
          <Button
            variant={state.status === 'add' ? 'primary' : 'secondary'}
            busy={busy}
            disabled={blocked}
            aria-describedby={titleId}
            onClick={onAdd}
          >
            {state.status === 'add' ? text.add : text.addMissing(state.missing)}
          </Button>
        )}
      </div>
    </li>
  )
}
