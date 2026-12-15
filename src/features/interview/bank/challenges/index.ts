import type { BankChallenge } from '@/features/interview/bank/format'
import { janelaDeVendas } from './janela-de-vendas'
import { menosMoedas } from './menos-moedas'
import { saidaDoLabirinto } from './saida-do-labirinto'
import { sinaisEquilibrados } from './sinais-equilibrados'
import { somaDosPares } from './soma-dos-pares'
import { textoEspelhado } from './texto-espelhado'

// Every coding challenge of the app's bank, two per difficulty for now (M6b brings 60).
export const CHALLENGES: readonly BankChallenge[] = [
  somaDosPares,
  textoEspelhado,
  janelaDeVendas,
  sinaisEquilibrados,
  saidaDoLabirinto,
  menosMoedas,
]
