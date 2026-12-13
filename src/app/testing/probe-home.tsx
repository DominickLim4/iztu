import { useState } from 'react'
import { useModuleHost } from '@/kernel'

// The content of the probe's block on Início, loaded on demand as a module's block is. Outside the
// module's screen and provider, its host lends a trash that moves nothing.

export function ProbeHomeBlock() {
  const { trash } = useModuleHost()
  const [answer, setAnswer] = useState<string | null>(null)
  return (
    <>
      <p>A sonda resumiu o dia.</p>
      <button
        type="button"
        onClick={() => {
          void trash('sonda/Grafos', 'Grafos').then((outcome) => {
            setAnswer(`Lixeira no Início: ${outcome.ok ? 'movida' : outcome.reason}`)
          })
        }}
      >
        Mover pelo Início
      </button>
      {answer === null ? null : <p>{answer}</p>}
    </>
  )
}

/**
 * The probe's other block, which draws its own frame: a block it inherits from the app (an id of
 * Início's own that a test hands to the probe), as a module that took over one of Início's blocks.
 */
export function ProbeOldBlock() {
  return (
    <section className="probe-old" aria-label="Resumo antigo">
      <p>O resumo antigo, agora da sonda.</p>
    </section>
  )
}
