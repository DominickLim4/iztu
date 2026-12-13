import type { ModuleHealth } from '@/kernel'
import { PROBE_FINDING } from './probe-contribution'

// What Saúde dos dados says of the probe's kind of finding, loaded with the screen as a module's
// words are.

export const health: ModuleHealth = {
  kinds: {
    [PROBE_FINDING]: {
      title: 'Avisos da sonda',
      one: 'aviso da sonda',
      many: 'avisos da sonda',
      about: 'Notas da sonda que pedem atenção.',
      details: (finding) => {
        const reason = finding['reason']
        return typeof reason === 'string' ? [`Motivo: ${reason}`] : []
      },
    },
  },
}
