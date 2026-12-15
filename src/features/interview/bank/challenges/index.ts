import type { BankChallenge } from '@/features/interview/bank/format'
import { acimaDaMedia } from './acima-da-media'
import { agendaDaQuadra } from './agenda-da-quadra'
import { autocompletar } from './autocompletar'
import { baldeacaoNoMetro } from './baldeacao-no-metro'
import { bitsDiferentes } from './bits-diferentes'
import { cabosEntreVilas } from './cabos-entre-vilas'
import { calcadaEsburacada } from './calcada-esburacada'
import { calculadoraDoCaixa } from './calculadora-do-caixa'
import { capitulosPorDia } from './capitulos-por-dia'
import { cardapioExato } from './cardapio-exato'
import { catraca } from './catraca'
import { chavesDoPredio } from './chaves-do-predio'
import { codigoDeCores } from './codigo-de-cores'
import { cofrinho } from './cofrinho'
import { correcaoDoDitado } from './correcao-do-ditado'
import { desfazer } from './desfazer'
import { diasDeChuva } from './dias-de-chuva'
import { digitoDoCpf } from './digito-do-cpf'
import { duplaDePresentes } from './dupla-de-presentes'
import { eleicaoDoGremio } from './eleicao-do-gremio'
import { encomendasComPrazo } from './encomendas-com-prazo'
import { filaDaPadaria } from './fila-da-padaria'
import { filaDoShow } from './fila-do-show'
import { gradeDeMaterias } from './grade-de-materias'
import { gruposDeCarona } from './grupos-de-carona'
import { inversoesNoRanking } from './inversoes-no-ranking'
import { janelaDeVendas } from './janela-de-vendas'
import { juntarChamadas } from './juntar-chamadas'
import { lampadasAcesas } from './lampadas-acesas'
import { maiorOutdoor } from './maior-outdoor'
import { maiorXor } from './maior-xor'
import { manchasDeMata } from './manchas-de-mata'
import { maratonaDeSeries } from './maratona-de-series'
import { maximaDaSemana } from './maxima-da-semana'
import { medianaMovel } from './mediana-movel'
import { menorTrechoComTodas } from './menor-trecho-com-todas'
import { menosMoedas } from './menos-moedas'
import { obraDaCasa } from './obra-da-casa'
import { ordenarVersoes } from './ordenar-versoes'
import { palavraMaisLonga } from './palavra-mais-longa'
import { paradasNaEstrada } from './paradas-na-estrada'
import { plantoes } from './plantoes'
import { pontoDoOnibus } from './ponto-do-onibus'
import { prazoDaBiblioteca } from './prazo-da-biblioteca'
import { produtoCampeao } from './produto-campeao'
import { rotaDoEntregador } from './rota-do-entregador'
import { rotaEmCaracol } from './rota-em-caracol'
import { rotaMaisBarata } from './rota-mais-barata'
import { ruasCriticas } from './ruas-criticas'
import { sacolasIguais } from './sacolas-iguais'
import { saidaDoLabirinto } from './saida-do-labirinto'
import { segundoLugar } from './segundo-lugar'
import { senhaRepetida } from './senha-repetida'
import { senhasPrioritarias } from './senhas-prioritarias'
import { sequenciaCrescente } from './sequencia-crescente'
import { sigla } from './sigla'
import { sinaisEquilibrados } from './sinais-equilibrados'
import { somaDosPares } from './soma-dos-pares'
import { textoEspelhado } from './texto-espelhado'
import { trechosZerados } from './trechos-zerados'

// Every coding challenge of the app's bank, 20 per difficulty, grouped by difficulty.
export const CHALLENGES: readonly BankChallenge[] = [
  // easy
  somaDosPares,
  textoEspelhado,
  eleicaoDoGremio,
  diasDeChuva,
  senhaRepetida,
  pontoDoOnibus,
  codigoDeCores,
  produtoCampeao,
  lampadasAcesas,
  juntarChamadas,
  cofrinho,
  palavraMaisLonga,
  acimaDaMedia,
  segundoLugar,
  desfazer,
  calcadaEsburacada,
  prazoDaBiblioteca,
  sigla,
  filaDaPadaria,
  digitoDoCpf,
  // medium
  janelaDeVendas,
  sinaisEquilibrados,
  maratonaDeSeries,
  duplaDePresentes,
  agendaDaQuadra,
  senhasPrioritarias,
  manchasDeMata,
  catraca,
  capitulosPorDia,
  gradeDeMaterias,
  gruposDeCarona,
  trechosZerados,
  filaDoShow,
  cardapioExato,
  plantoes,
  paradasNaEstrada,
  baldeacaoNoMetro,
  ordenarVersoes,
  rotaEmCaracol,
  bitsDiferentes,
  // hard
  saidaDoLabirinto,
  menosMoedas,
  medianaMovel,
  menorTrechoComTodas,
  rotaMaisBarata,
  correcaoDoDitado,
  maiorOutdoor,
  sacolasIguais,
  obraDaCasa,
  cabosEntreVilas,
  sequenciaCrescente,
  maximaDaSemana,
  inversoesNoRanking,
  rotaDoEntregador,
  chavesDoPredio,
  calculadoraDoCaixa,
  maiorXor,
  encomendasComPrazo,
  autocompletar,
  ruasCriticas,
]
