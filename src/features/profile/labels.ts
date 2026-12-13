import type { Place, TourStep } from '@/kernel'

// What the app shows of Perfil before its screen and its chip are loaded: its name, its address,
// its command in the palette, the plain row that stands in for the chip, its guide, and the lines
// of the pane while the screen arrives. Small on purpose: the first load carries it, never the
// screen's own texts (./strings).

/** The module's id: also the id of its guide (a guide a device has seen stays seen). */
export const PROFILE_ID = 'profile'

/** The first segment of its address: '#/perfil', as before it was a module. */
export const PROFILE_SLUG = 'perfil'

/** Perfil's one place: its screen. */
export const profilePlace: Place = { name: 'module', module: PROFILE_ID }

export const profileLabels = {
  name: 'Perfil',
  goProfile: 'Ir para Perfil',
  keywords: ['perfil', 'pontos', 'conquistas', 'nivel', 'historico', 'estatisticas'],
  loading: 'Carregando o perfil…',
  loadFailed: 'Não foi possível carregar o perfil.',
}

/** Its guide, step by step, each on a part of the screen marked with `data-tour`. */
export const profileTour: readonly TourStep[] = [
  {
    title: 'Seu perfil',
    text: 'Seu nível, seus pontos e os dias seguidos de estudo. O anel enche até o próximo nível.',
    target: 'profile-head',
  },
  {
    title: 'Seu banner',
    text: 'Coloque uma imagem no alto do perfil e escolha a parte que fica à vista. Sem imagem, aparece um desenho com as cores do tema.',
    target: 'profile-banner',
  },
  {
    title: 'Editar perfil',
    text: 'Coloque seu nome, uma foto e uma frase sobre você.',
    target: 'profile-edit',
  },
  {
    title: 'Próximas conquistas',
    text: 'As conquistas mais perto de sair. Ao lado, como ganhar pontos: estudar, revisar, concluir aulas e mais.',
    target: 'profile-goals',
  },
  {
    title: 'Seu ano de estudo',
    text: 'Cada quadradinho é um dia; quanto mais forte a cor, mais você estudou naquele dia.',
    target: 'profile-grid',
  },
]
