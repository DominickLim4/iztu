import type { BankQuestion } from '@/features/interview/bank/format'
import { bancos } from './bancos'
import { complexidade } from './complexidade'
import { estruturas } from './estruturas'
import { javascript } from './javascript'
import { linguagens } from './linguagens'
import { padroes } from './padroes'
import { python } from './python'
import { redes } from './redes'
import { sistemas } from './sistemas'

// Every question of the app's bank: a list per topic, in this order. The first lists keep their
// place so the ids and order of the questions published first never change.
export const QUESTIONS: readonly BankQuestion[] = [
  ...estruturas,
  ...complexidade,
  ...linguagens,
  ...sistemas,
  ...javascript,
  ...python,
  ...redes,
  ...bancos,
  ...padroes,
]
