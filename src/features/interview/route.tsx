import { useMemo } from 'react'
import { useModuleHost, usePane, type ScreenProps } from '@/kernel'
import { prepareRunner, run } from '@/runner'
import { useOpenVault } from '@/session'
import { seededRandom } from './engine/draw'
import { InterviewScreen } from './InterviewScreen'
import { INTERVIEW_ID } from '@/vault/contrib/interview-format'
import type { InterviewLocation } from './places'
import type { InterviewServices } from './services'

// The training's screen as the shell loads it (on demand, from ./module). It gives the screen what
// it needs of the app through the module's ports: the device (the training under way, per vault,
// and the last choices), the event log (an `ext` event of the module per training), the status
// line and the pane; and the shared runner, where the person's code runs isolated from the page.

const runKey = (vaultId: string) => `interview-run:${vaultId}`
const CHOICE_KEY = 'interview-choice'

function useInterviewServices(): InterviewServices {
  const pane = usePane()
  const host = useModuleHost()
  const vaultId = useOpenVault().info.vaultId
  return useMemo<InterviewServices>(() => {
    const { announce, local } = host
    const slot = (key: string) => ({
      load: () => local.get<unknown>(key),
      save: (value: unknown) => local.set(key, value),
      clear: () => local.delete(key),
    })
    return {
      run: slot(runKey(vaultId)),
      choice: slot(CHOICE_KEY),
      record: (data) => host.recordExt('session', data),
      announce: (message, tone) => {
        announce(message, tone)
      },
      now: () => Date.now(),
      random: () => seededRandom((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0),
      runCode: (request, options) => run(request, options),
      prepare: (lang) => {
        void prepareRunner(lang).catch(() => undefined)
      },
      goStart: () => {
        // The module's first screen ('#/treino'); its domain part has the same id. Not through
        // ./places, which the first load carries: a screen importing it would split it out.
        pane.go({ name: 'module', module: INTERVIEW_ID })
      },
    }
  }, [host, pane, vaultId])
}

/** Entrevistas: the first screen, a training under way, or its result. */
export function InterviewRoute({ location, headingRef }: ScreenProps<InterviewLocation>) {
  const services = useInterviewServices()
  return <InterviewScreen location={location} services={services} headingRef={headingRef} />
}
