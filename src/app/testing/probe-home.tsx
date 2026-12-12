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
