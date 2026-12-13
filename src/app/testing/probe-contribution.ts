import type { DomainContribution } from '@/vault'

// The probe's domain part, for tests: a kind of finding of its own in Saúde dos dados
// ('sonda-aviso'), one for each note right inside sonda/ whose name starts with "Aviso", and the
// notes of sonda/ as its own (never loose notes). An index made with it lists the probe's kind
// after the core's and the app's modules' (it comes last in the list a test hands the index).

export const PROBE_FINDING = 'sonda-aviso'

const WARNING = /^sonda\/(Aviso[^/]*)\.md$/u

export const probeContribution: DomainContribution = {
  id: 'sonda',
  queries: [],
  health: {
    kinds: [PROBE_FINDING],
    ownsNote: { place: (path) => (/^sonda\//iu.test(path) ? 'sonda' : null) },
    findings: (view) =>
      [...view.notes().keys()].sort().flatMap((path) => {
        const name = WARNING.exec(path)?.[1]
        return name === undefined
          ? []
          : [{ kind: PROBE_FINDING, path, title: name, reason: 'pede atenção' }]
      }),
  },
}
