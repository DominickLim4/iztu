import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { placeHref, useModuleHost, usePane, type ScreenProps } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useIndexData, useOpenVault, useSession } from '@/session'
import { moveToTrash, noteFileName, pathKey, restoreFromTrash } from '@/vault'
import { readSettingsFile } from '@/vault/settings'
import {
  createGuide,
  editGuide,
  readGuides,
  type GuideFile,
  type GuideShelf,
} from '@/vault/sources'
import {
  addLink,
  guideNameOf,
  moveLink,
  removeLink,
  SourceEditError,
  updateGuideMeta,
  updateLink,
  type LinkRef,
  type SourceLink,
  type SourceSection,
} from '@/vault/sources-format'
import { studyFieldOf, type StudyField } from '@/vault/study-field'
import { ACERVOS, type Acervo } from './acervos'
import { groupOf, groupToWrite, sourceGroup } from './groups'
import type { SourceFilter } from './model'
import { guidePath, SOURCES_FOLDER, SOURCES_ID, type SourcesLocation } from './places'
import { takeSourcesRequest, useSourcesRequest } from './requests'
import { startSeed, useSeeding } from './seeding'
import {
  AcervosDialog,
  GuideDialog,
  LinkDialog,
  MoveDialog,
  type GuideChoice,
  type LinkChoice,
} from './screen/dialogs'
import { GuideScreen } from './screen/GuideScreen'
import { SourcesHome, type SourcesData } from './screen/SourcesHome'
import { sourcesStrings } from './strings'
import { ConfirmDialog, Notice } from '@/ui'
import './sources.css'

// Fontes' screen as the shell loads it (on demand, from ./module): it reads the guides in fontes/,
// writes every edit over the version of the file just read (never over a change made elsewhere),
// adds a ready-made collection when the person asks for it in the Acervos panel (never by itself;
// the opening's answer only marks the one it suggests) and takes the requests of the palette and
// of "Novo".

const text = sourcesStrings.outcome

function affectsSources(changed: VaultPath[]): boolean {
  const folder = `${SOURCES_FOLDER}/`
  return changed.some((path) => path.toLowerCase().startsWith(folder))
}

function refOf(link: SourceLink): LinkRef {
  return { line: link.line, url: link.url, name: link.name }
}

function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !(event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
}

type Dialog =
  | { kind: 'link'; guide: GuideFile | null; section: string | null }
  | { kind: 'edit-link'; guide: GuideFile; link: SourceLink; section: SourceSection }
  | { kind: 'move-link'; guide: GuideFile; link: SourceLink }
  | { kind: 'guide'; guide: GuideFile | null }
  | { kind: 'trash'; guide: GuideFile }
  | { kind: 'acervos' }

export function SourcesRoute({ location, headingRef }: ScreenProps<SourcesLocation>) {
  const vault = useOpenVault()
  const session = useSession()
  const { announce } = useModuleHost()
  const pane = usePane()
  const fs = vault.fs

  const [attempt, setAttempt] = useState(0)
  const read = useMemo(
    () => () => readGuides(fs),
    // A new reader for each attempt: useIndexData reads again when its reader changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fs, attempt],
  )
  const measured = useIndexData(read, affectsSources)
  const refresh = useCallback(() => {
    setAttempt((value) => value + 1)
  }, [])
  const shelf: GuideShelf | null = measured.status === 'ready' ? measured.value : null
  const guides = useMemo(() => shelf?.guides ?? [], [shelf])

  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<ReadonlySet<SourceFilter>>(new Set())
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [trashing, setTrashing] = useState(false)

  const guideAt = useCallback(
    (name: string) => {
      const key = pathKey(guidePath(name))
      return guides.find((guide) => pathKey(guide.path) === key) ?? null
    },
    [guides],
  )
  const shown = location.guide === null ? null : guideAt(location.guide)

  const goHome = useCallback(() => {
    pane.go({ name: 'module', module: SOURCES_ID })
  }, [pane])
  const goGuide = useCallback(
    (path: VaultPath) => {
      pane.go({ name: 'module', module: SOURCES_ID, path: [guideNameOf(path)] })
    },
    [pane],
  )

  /** Writes `edit` over the guide as it is now; says what went wrong, and returns whether saved. */
  const write = useCallback(
    async (path: VaultPath, edit: (text: string) => string): Promise<boolean> => {
      if (!(await session.flushPending(path))) {
        announce(text.unsaved, 'negative')
        return false
      }
      try {
        const result = await editGuide(fs, path, edit)
        if (result.status === 'saved') return true
        announce(text[result.status], 'negative')
      } catch (error) {
        if (!(error instanceof SourceEditError)) throw error
        announce(error.reason === 'gone' ? text.gone : text.refused, 'negative')
        refresh()
      }
      return false
    },
    [announce, fs, refresh, session],
  )

  // ---- seeding ----------------------------------------------------------------------------------

  const running = useSeeding()
  // A run that ended stays busy until the reading of fontes/ has the files it wrote: the panel
  // never shows "Adicionar" again for a moment before "Adicionado".
  const [settling, setSettling] = useState<{ id: string; paths: VaultPath[] } | null>(null)
  const seed = useCallback(
    (acervo: Acervo) => {
      startSeed(fs, acervo, (written) => {
        if (written.created.length > 0) setSettling({ id: acervo.id, paths: written.created })
      }).then(
        (result) => {
          if (result === null) return
          announce(
            text.seeded(acervo.name, result.created.length, result.skipped.length),
            'positive',
          )
          refresh()
        },
        () => {
          announce(text.seedFailed, 'negative')
        },
      )
    },
    [announce, fs, refresh],
  )
  /** Every file of fontes/, guide or not: a collection never writes over one of their names. */
  const taken = useMemo(
    () => (shelf === null ? [] : [...shelf.guides, ...shelf.others].map((item) => item.path)),
    [shelf],
  )
  if (settling !== null) {
    const read = new Set(taken.map(pathKey))
    if (settling.paths.every((path) => read.has(pathKey(path)))) setSettling(null)
  }
  const adding = running ?? settling?.id ?? null

  // ---- requests from the palette and "Novo" -------------------------------------------------------

  // A dialog asked for from elsewhere shows once the guides are read; closing it takes the request.
  const request = useSourcesRequest()
  const asked: Dialog | null =
    shelf === null || request === null
      ? null
      : request.kind === 'acervos'
        ? { kind: 'acervos' }
        : request.kind === 'guide' || guides.length === 0
          ? { kind: 'guide', guide: null }
          : {
              kind: 'link',
              guide: request.guide === null ? null : guideAt(request.guide),
              section: null,
            }
  const open = dialog ?? asked
  const fromRequest = dialog === null && asked !== null
  const close = useCallback(() => {
    setDialog(null)
    if (fromRequest) takeSourcesRequest()
  }, [fromRequest])

  // What the person said they study, read when the Acervos panel opens: it marks the suggested one.
  const [field, setField] = useState<StudyField | null>(null)
  const acervosOpen = open?.kind === 'acervos'
  useEffect(() => {
    if (!acervosOpen) return
    let live = true
    readSettingsFile(fs).then(
      ({ file, unreadable }) => {
        if (live) setField(unreadable ? null : studyFieldOf(file))
      },
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [acervosOpen, fs])

  // ---- links ------------------------------------------------------------------------------------

  const submitLink = useCallback(
    async (choice: LinkChoice, editing: { link: SourceLink; guide: GuideFile } | null) => {
      const saved =
        editing === null
          ? await write(choice.guide.path, (current) =>
              addLink(current, choice.link, choice.section),
            )
          : await write(editing.guide.path, (current) =>
              updateLink(current, refOf(editing.link), choice.link, choice.section),
            )
      refresh()
      if (!saved) return
      announce(
        editing === null
          ? text.added(choice.link.name, choice.guide.guide.title)
          : text.saved(choice.link.name),
        'positive',
      )
    },
    [announce, refresh, write],
  )

  const reorder = useCallback(
    (guide: GuideFile, link: SourceLink, by: -1 | 1) => {
      write(guide.path, (current) => moveLink(current, refOf(link), by))
        .then(refresh)
        .catch(() => {
          announce(text.failed, 'negative')
        })
    },
    [announce, refresh, write],
  )

  const remove = useCallback(
    (guide: GuideFile, link: SourceLink, section: SourceSection) => {
      let after: string | null = null
      let before: string | null = null
      const run = async () => {
        const saved = await write(guide.path, (current) => {
          before = current
          after = removeLink(current, refOf(link))
          return after
        })
        refresh()
        if (!saved) return
        announce(text.removed(link.name), 'positive', {
          action: {
            label: text.undo,
            run: () => {
              // The text as it was when nothing changed since; else the link back, at its section's end.
              write(guide.path, (current) =>
                current === after && before !== null
                  ? before
                  : addLink(current, link, section.title),
              )
                .then(refresh)
                .catch(() => {
                  announce(text.failed, 'negative')
                })
            },
          },
        })
      }
      run().catch(() => {
        announce(text.failed, 'negative')
      })
    },
    [announce, refresh, write],
  )

  const moveToGuide = useCallback(
    async (from: GuideFile, link: SourceLink, to: GuideFile) => {
      // Into the other guide first: a failure in between leaves the link in both, never in neither.
      if (!(await write(to.path, (current) => addLink(current, link, null)))) {
        refresh()
        return
      }
      const removed = await write(from.path, (current) => removeLink(current, refOf(link)))
      refresh()
      if (removed) announce(text.moved(link.name, to.guide.title), 'positive')
    },
    [announce, refresh, write],
  )

  // ---- guides -----------------------------------------------------------------------------------

  const submitGuide = useCallback(
    async (choice: GuideChoice, editing: GuideFile | null) => {
      const { group, ...rest } = choice
      if (editing === null) {
        // The name it will most likely get: "Outras" on a name the collection groups says so.
        const written = groupToWrite(group ?? null, noteFileName(rest.title) ?? '')
        const path = await createGuide(fs, written === null ? rest : { ...rest, group: written })
        refresh()
        announce(text.guideCreated(choice.title), 'positive')
        goGuide(path)
        return
      }
      const meta =
        group === undefined ? rest : { ...rest, group: groupToWrite(group, editing.path) }
      const saved = await write(editing.path, (current) => updateGuideMeta(current, meta))
      refresh()
      if (saved) announce(text.guideSaved(choice.title), 'positive')
    },
    [announce, fs, goGuide, refresh, write],
  )

  const trash = useCallback(
    (guide: GuideFile) => {
      setTrashing(true)
      const run = async () => {
        if (!(await session.flushPending(guide.path))) {
          announce(text.unsaved, 'negative')
          return
        }
        const item = await moveToTrash(fs, guide.path)
        setDialog(null)
        goHome()
        refresh()
        announce(text.trashed(guide.guide.title), 'positive', {
          action: {
            label: text.undo,
            run: () => {
              restoreFromTrash(fs, item.id).then(
                () => {
                  refresh()
                  announce(text.restored(guide.guide.title), 'positive')
                },
                () => {
                  announce(text.failed, 'negative')
                },
              )
            },
          },
        })
      }
      run()
        .catch(() => {
          announce(text.trashFailed, 'negative')
        })
        .finally(() => {
          setTrashing(false)
        })
    },
    [announce, fs, goHome, refresh, session],
  )

  // ---- the screen -------------------------------------------------------------------------------

  const data: SourcesData =
    shelf !== null
      ? { status: 'ready', guides }
      : measured.status === 'error'
        ? { status: 'error' }
        : { status: 'loading' }

  const homeHref = placeHref({ name: 'module', module: SOURCES_ID })

  let body
  if (location.guide !== null && shelf !== null && shown === null) {
    body = (
      <div className="src">
        <header className="src-head">
          <h1 ref={headingRef} tabIndex={-1}>
            {location.guide}
          </h1>
        </header>
        <Notice tone="warning" title={sourcesStrings.guide.missing}>
          {sourcesStrings.guide.missingHint}
        </Notice>
        <p>
          <a
            href={homeHref}
            onClick={(event) => {
              if (!isPlainClick(event)) return
              event.preventDefault()
              goHome()
            }}
          >
            {sourcesStrings.guide.backLabel}
          </a>
        </p>
      </div>
    )
  } else if (shown !== null) {
    body = (
      <GuideScreen
        key={shown.path}
        headingRef={headingRef}
        guide={shown}
        group={(() => {
          const id = groupOf(shown)
          return id === null ? null : sourceGroup(id)
        })()}
        canMove={guides.length > 1}
        homeHref={homeHref}
        onHome={(event) => {
          if (!isPlainClick(event)) return
          event.preventDefault()
          goHome()
        }}
        onAddLink={() => {
          setDialog({ kind: 'link', guide: shown, section: null })
        }}
        onEditGuide={() => {
          setDialog({ kind: 'guide', guide: shown })
        }}
        onOpenFile={() => {
          pane.go({ name: 'note', path: shown.path, edit: true })
        }}
        onTrash={() => {
          setDialog({ kind: 'trash', guide: shown })
        }}
        onEditLink={(link, section) => {
          setDialog({ kind: 'edit-link', guide: shown, link, section })
        }}
        onMoveLink={(link, by) => {
          reorder(shown, link, by)
        }}
        onMoveToGuide={(link) => {
          setDialog({ kind: 'move-link', guide: shown, link })
        }}
        onRemoveLink={(link, section) => {
          remove(shown, link, section)
        }}
      />
    )
  } else {
    body = (
      <SourcesHome
        headingRef={headingRef}
        data={location.guide === null ? data : { status: 'loading' }}
        onRetry={refresh}
        query={query}
        onQueryChange={setQuery}
        filters={filters}
        onFiltersChange={setFilters}
        hrefOf={(guide) =>
          placeHref({ name: 'module', module: SOURCES_ID, path: [guideNameOf(guide.path)] })
        }
        onOpen={(guide, event) => {
          if (!isPlainClick(event)) return
          event.preventDefault()
          goGuide(guide.path)
        }}
        onAddLink={() => {
          setDialog(
            guides.length === 0
              ? { kind: 'guide', guide: null }
              : { kind: 'link', guide: null, section: null },
          )
        }}
        onNewGuide={() => {
          setDialog({ kind: 'guide', guide: null })
        }}
        onAcervos={() => {
          setDialog({ kind: 'acervos' })
        }}
      />
    )
  }

  return (
    <>
      {body}
      {open?.kind === 'link' ? (
        <LinkDialog
          guides={guides}
          initial={{ guide: open.guide, section: open.section }}
          onClose={close}
          onSubmit={(choice) => submitLink(choice, null)}
        />
      ) : null}
      {open?.kind === 'edit-link' ? (
        <LinkDialog
          guides={guides}
          initial={{ guide: open.guide, section: open.section.title, link: open.link }}
          onClose={close}
          onSubmit={(choice) => submitLink(choice, { link: open.link, guide: open.guide })}
        />
      ) : null}
      {open?.kind === 'move-link' ? (
        <MoveDialog
          name={open.link.name}
          guides={guides.filter((guide) => guide.path !== open.guide.path)}
          onClose={close}
          onSubmit={(to) => moveToGuide(open.guide, open.link, to)}
        />
      ) : null}
      {open?.kind === 'guide' ? (
        <GuideDialog
          initial={open.guide}
          onClose={close}
          onSubmit={(choice) => submitGuide(choice, open.guide)}
        />
      ) : null}
      {open?.kind === 'acervos' ? (
        <AcervosDialog
          acervos={ACERVOS}
          taken={taken}
          field={field}
          adding={adding}
          onAdd={seed}
          onClose={close}
        />
      ) : null}
      {open?.kind === 'trash' ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next && !trashing) close()
          }}
          title={sourcesStrings.confirmTrash.title(open.guide.guide.title)}
          description={sourcesStrings.confirmTrash.body}
          confirmLabel={sourcesStrings.confirmTrash.confirm}
          tone="danger"
          busy={trashing}
          onConfirm={() => {
            trash(open.guide)
          }}
        />
      ) : null}
    </>
  )
}
