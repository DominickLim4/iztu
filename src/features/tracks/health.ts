import type { HealthKindTexts, ModuleHealth } from '@/kernel'
import type { TrackItemFinding } from '@/vault/contrib/tracks'

// What Saúde dos dados says of Roadmaps' kind of finding ('track-item'): loaded with that screen,
// never with the app's first load.

const trackItem: HealthKindTexts = {
  title: 'Itens de roadmap sem destino',
  one: 'item de roadmap sem destino',
  many: 'itens de roadmap sem destino',
  about: 'Itens de roadmap que apontam para algo que não existe.',
  details: (finding) => [`Procura “${(finding as TrackItemFinding).target}”`],
}

export const health: ModuleHealth = { kinds: { 'track-item': trackItem } }
