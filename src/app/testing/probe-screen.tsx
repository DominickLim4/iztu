import { useEffect, useState } from 'react'
import { go, useModuleHost, usePane, type ScreenProps } from '@/kernel'
import type { ProbeLocation } from './probe-module'
import { probeFold, useProbeFold } from './probe-fold'
import { useProbeCount, useProviderTrash } from './probe-provider'

// The probe's screen, loaded on demand as a module's screen is: it shows its place and uses each
// port a module's screen has (its pane and the one beside, the room beside it, where a place is
// shown, a course and a section of it, a note at a line, a note in the notes' editor, the status
// line, the offline notice, the device, the notes' Markdown reader and the built-in theme, the
// notes' code asked for ahead), and the count its provider holds. On an item it draws the pane's
// header.

/** The probe's key on the device: a module keeps its own keys ('<id>-…'). */
const DEVICE_KEY = 'sonda-nota'

/** The note the probe opens beside itself. */
const NOTE = 'sonda/Nota.md'

/** The note the probe writes with the notes' writer. */
const WRITTEN_NOTE = 'sonda/Escrita.md'

/** What the notes' views show while their code comes, or when it did not. */
const NOTE_TEXTS = { loading: 'Trazendo a nota da sonda…', loadFailed: 'A nota da sonda não veio.' }

/** The note the probe opens at the line of its second task. */
const TASKS_NOTE = 'sonda/Tarefas.md'

/** The course the probe goes to, whole or at a section of its outline. */
const COURSE = 'courses/Python'

/** The lesson's note the probe asks for, as any note and in the notes' editor. */
const LESSON_NOTE = 'courses/Python/01-a.md'

/** Where a place is, as the screen says it. */
function where(pane: string | null, own: string): string {
  if (pane === null) return 'em nenhum painel'
  return pane === own ? 'neste painel' : 'em outro painel'
}

export function ProbeScreen(props: ScreenProps<ProbeLocation>) {
  const { file } = props.location
  return file === undefined ? <ProbeMain {...props} /> : <ProbeFile file={file} {...props} />
}

/** A file of the probe's kind, on its own screen: its name and its path. */
function ProbeFile({
  file,
  headingRef,
  paneChrome,
}: ScreenProps<ProbeLocation> & { file: string }) {
  return (
    <div className="probe">
      <header className="probe-head">
        <h1 ref={headingRef} tabIndex={-1}>
          {file.slice(file.lastIndexOf('/') + 1)}
        </h1>
        {paneChrome === undefined || paneChrome === null ? null : (
          <span className="probe-chrome">{paneChrome}</span>
        )}
      </header>
      <p>Ensaio {file}</p>
    </div>
  )
}

function ProbeMain({ location, headingRef, paneChrome }: ScreenProps<ProbeLocation>) {
  const pane = usePane()
  const host = useModuleHost()
  const { announce, OfflineHint, local, markdown, builtInTheme, trash } = host
  const [read, setRead] = useState<string | null>(null)
  const count = useProbeCount()
  const providerTrash = useProviderTrash()
  const listFolded = useProbeFold()
  const [shownNote, setShownNote] = useState<'read' | 'write' | null>(null)
  const [readText, setReadText] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const [kept, setKept] = useState<string | null>(null)
  const [saved, setSaved] = useState(0)
  const [answer, setAnswer] = useState<string | null>(null)
  const self = {
    name: 'module',
    module: 'sonda',
    path: location.item === null ? [] : ['item', location.item],
  } as const
  useEffect(() => {
    let current = true
    void local.get<string>(DEVICE_KEY).then((value) => {
      if (current) setKept(value ?? null)
    })
    return () => {
      current = false
    }
  }, [local, saved])
  return (
    <div className="probe">
      <header className="probe-head">
        <h1 ref={headingRef} tabIndex={-1} data-tour="probe-heading">
          Sonda
        </h1>
        {paneChrome === undefined || paneChrome === null ? null : (
          <span className="probe-chrome">{paneChrome}</span>
        )}
      </header>
      <p>
        {location.item === null
          ? `Nenhum item, aba ${location.tab}`
          : `Item ${location.item}, aba ${location.tab}`}
      </p>
      {count === null ? null : <p>{`Contagem ${String(count)}`}</p>}
      {kept === null ? null : <p>{`No aparelho: ${kept}`}</p>}
      <p>{`Tema embutido: ${builtInTheme()}`}</p>
      <p>{pane.room ? 'Cabe um painel ao lado' : 'Não cabe um painel ao lado'}</p>
      <p>
        {listFolded === null
          ? 'Lista da sonda sem leitura'
          : `Lista da sonda ${listFolded ? 'recolhida' : 'aberta'}`}
      </p>
      <button
        type="button"
        onClick={() => {
          probeFold.fold(listFolded !== true)
        }}
      >
        Mudar a lista da sonda
      </button>
      <p>
        {pane.notes === null
          ? 'Sem notas ao lado'
          : [
              `Notas ao lado ${pane.notes.paired ? 'em par' : 'fora do par'}`,
              pane.notes.shown ? 'juntas' : 'não juntas',
              `à ${pane.notes.side === 'left' ? 'esquerda' : 'direita'}`,
              `lista ${pane.notes.list ? 'aberta' : 'recolhida'}`,
            ].join(', ')}
      </p>
      {pane.notes === null ? null : (
        <>
          <button type="button" onClick={pane.notes.open}>
            Abrir as notas ao lado
          </button>
          <button type="button" onClick={pane.notes.close}>
            Fechar as notas ao lado
          </button>
          <button type="button" onClick={pane.notes.swap}>
            Trocar as notas de lado
          </button>
          <button
            type="button"
            onClick={() => {
              pane.notes?.setList(!pane.notes.list)
            }}
          >
            Mudar a lista ao lado das notas
          </button>
        </>
      )}
      {answer === null ? null : <p>{answer}</p>}
      {read === null ? null : <p>{`Markdown lido: ${read}`}</p>}
      <OfflineHint />
      <button
        type="button"
        onClick={() => {
          setShownNote('read')
        }}
      >
        Mostrar a nota lida
      </button>
      <button
        type="button"
        onClick={() => {
          setShownNote('write')
        }}
      >
        Mostrar a nota escrita
      </button>
      <button
        type="button"
        onClick={() => {
          host.notes.prefetch()
        }}
      >
        Preparar as notas
      </button>
      {readText === null ? null : <p>{`Texto lido: ${readText}`}</p>}
      {pointed === null ? null : <p>{pointed}</p>}
      {shownNote === 'read' ? (
        <host.notes.Reader
          path={NOTE}
          label="Nota da sonda"
          open={(path) => {
            pane.go({ name: 'note', path })
          }}
          texts={NOTE_TEXTS}
          annotations={{
            runs: [{ start: 0, end: 3, key: 'm1', keys: ['m1'], color: 'yellow' }],
            handles: [
              { key: 'm1', at: 3, color: 'yellow', label: 'Marca da sonda', comment: false },
            ],
            onText: setReadText,
            onSelection: () => undefined,
            onAnnotation: (event) => {
              if (event.kind === 'activate') setPointed(`Marca ${event.key} ativada`)
            },
          }}
        />
      ) : null}
      {shownNote === 'write' ? (
        <host.notes.Writer
          path={WRITTEN_NOTE}
          title="Escrita da sonda"
          open={(path) => {
            pane.go({ name: 'note', path })
          }}
          texts={NOTE_TEXTS}
          head={({ status }) => <div className="probe-writer-head">Painel da sonda {status}</div>}
          tools={(controls) => (
            <button
              type="button"
              {...controls.toolProps}
              onClick={() => {
                controls.insertBlock('sonda', 'dentro')
              }}
            >
              Bloco da sonda
            </button>
          )}
        />
      ) : null}
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'module', module: 'sonda', path: ['item', 'B'], query: 'aba=detalhe' })
        }}
      >
        Abrir o item B
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'module', module: 'sonda', path: ['item', 'C'] }, { beside: true })
        }}
      >
        Abrir o item C ao lado
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'module', module: 'sonda', path: ['item', 'A'] }, { beside: true })
        }}
      >
        Abrir o item A ao lado
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'course', course: COURSE })
        }}
      >
        Ir ao curso
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'course', course: COURSE, module: 'Funções' }, { beside: true })
        }}
      >
        Abrir a seção do curso ao lado
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'note', path: NOTE }, { beside: true, stay: true })
        }}
      >
        Abrir a nota ao lado e ficar
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'note', path: TASKS_NOTE, line: 1 })
        }}
      >
        Abrir a nota na linha 1
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'note', path: LESSON_NOTE })
        }}
      >
        Abrir a aula
      </button>
      <button
        type="button"
        onClick={() => {
          pane.go({ name: 'note', path: LESSON_NOTE, edit: true })
        }}
      >
        Abrir a aula no editor
      </button>
      <button
        type="button"
        onClick={() => {
          go({ name: 'note', path: TASKS_NOTE, line: 1 })
        }}
      >
        Ir à nota na linha 1
      </button>
      <button
        type="button"
        onClick={() => {
          setAnswer(`A nota está ${where(pane.shownIn({ name: 'note', path: NOTE }), pane.id)}`)
        }}
      >
        Onde está a nota
      </button>
      <button
        type="button"
        onClick={() => {
          setAnswer(`Este lugar está ${where(pane.shownIn(self), pane.id)}`)
        }}
      >
        Onde está este lugar
      </button>
      <button
        type="button"
        onClick={() => {
          setAnswer(pane.focusOther(self) ? 'Outro painel em foco' : 'Nenhum outro painel o mostra')
        }}
      >
        Mostrar no outro painel
      </button>
      <button
        type="button"
        onClick={() => {
          setAnswer(pane.focused() ? 'Este painel tem o foco' : 'Este painel não tem o foco')
        }}
      >
        Tem o foco
      </button>
      <button
        type="button"
        onClick={() => {
          void local.set(DEVICE_KEY, 'guardado').then(() => {
            setSaved((value) => value + 1)
          })
        }}
      >
        Guardar no aparelho
      </button>
      <button
        type="button"
        onClick={() => {
          void markdown().then((parse) => {
            const doc = parse('# Olá\n\nUm *texto*.')
            setRead((doc.content ?? []).map((node) => node.type ?? '?').join(', '))
          })
        }}
      >
        Ler Markdown
      </button>
      {(
        [
          [
            'Mover o item para a lixeira',
            location.item === null ? 'sonda/?' : `sonda/${location.item}`,
          ],
          ['Mover a pasta da sonda para a lixeira', 'sonda'],
          ['Mover uma pasta das notas para a lixeira', 'notes/Outra'],
          ['Mover por um caminho que sai da sonda', 'sonda/../notes/Outra'],
        ] as const
      ).map(([label, dir]) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            void trash(dir, location.item ?? dir).then((outcome) => {
              setAnswer(`Lixeira: ${outcome.ok ? 'movida' : outcome.reason}`)
            })
          }}
        >
          {label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          void providerTrash?.(`sonda/${location.item ?? '?'}`, 'Pelo provedor').then((outcome) => {
            setAnswer(`Lixeira do provedor: ${outcome.ok ? 'movida' : outcome.reason}`)
          })
        }}
      >
        Mover o item para a lixeira pelo provedor
      </button>
      <button
        type="button"
        onClick={() => {
          announce('A sonda falou.', 'positive')
        }}
      >
        Falar
      </button>
      <button
        type="button"
        onClick={() => {
          void host.record((log, device) => log.newStudiedEvent({ note: 'sonda-estudada' }, device))
        }}
      >
        Registrar na sonda
      </button>
    </div>
  )
}
