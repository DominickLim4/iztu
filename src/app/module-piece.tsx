import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { Button, Spinner } from '@/ui'
import { strings } from './strings'
import './module-piece.css'

// A piece a module adds to a screen of the app (a row of Configurações, a block of Início): its
// code arrives on demand. Until then the piece shows a spinner; if the load fails, a sentence and
// "Tentar de novo", which loads it again.

export interface ModulePieceProps {
  /** Loads the piece's component; the same function as long as the piece is the same. */
  load: () => Promise<ComponentType>
  /** Said when the load failed: what did not load, and what to do. */
  failed: string
  className?: string
  /**
   * Once loaded, the piece stands by itself, without the box around it (a block that draws its own
   * frame); the box holds only the spinner and the failure.
   */
  bare?: boolean
}

export function ModulePiece({ load, failed, className, bare = false }: ModulePieceProps) {
  const [loaded, setLoaded] = useState<{ load: unknown; Piece: ComponentType } | null>(null)
  const [failedLoad, setFailedLoad] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    load().then(
      (Piece) => {
        if (current) setLoaded({ load, Piece })
      },
      () => {
        if (current) setFailedLoad(() => load)
      },
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  const retry = useCallback(() => {
    // "Tentar de novo" goes away while the piece loads: the keyboard stays in the piece (Tab goes
    // on to what it holds) instead of falling back to the start of the page.
    if (box.current?.contains(document.activeElement) === true) box.current.focus()
    setFailedLoad(null)
    setAttempt((value) => value + 1)
  }, [])

  const Piece = loaded?.load === load ? loaded.Piece : null
  if (bare && Piece !== null) return <Piece />
  let content
  if (Piece !== null) content = <Piece />
  else if (failedLoad === load) {
    content = (
      <>
        <p role="alert">{failed}</p>
        <Button size="sm" onClick={retry}>
          {strings.moduleParts.retry}
        </Button>
      </>
    )
  } else content = <Spinner size={16} />
  return (
    <div ref={box} tabIndex={-1} className={['module-piece', className].filter(Boolean).join(' ')}>
      {content}
    </div>
  )
}
