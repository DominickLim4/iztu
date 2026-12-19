import { CATEGORY_LIMITS } from '@/vault/course-category'
import { MAX_ROADMAP_NODES, type RoadmapNode } from '@/vault/roadmap-format'
import { OUTLINE_EXAMPLE, OUTLINE_LIMITS, parseRoadmapOutline } from '@/vault/roadmap-outline'
import { TOOL_LIMITS, type CreateRoadmapInput } from './inputs'
import type { ToolOutput } from './output'

// The format the writing tools take (roadmaps: the server no longer writes courses), told to the
// model from the same constants their validators use: the app's own limits (roadmap-outline,
// roadmap-format, course-category) and the tools' bounds (TOOL_LIMITS), with the app's example
// roadmap.

/** The app's example roadmap (the one its own request to a chat shows), as create_roadmap input. */
export function exampleRoadmap(): CreateRoadmapInput {
  const outline = parseRoadmapOutline(OUTLINE_EXAMPLE)
  const { nodes } = outline.roadmap
  const childrenOf = (key: string) => nodes.filter((node) => node.parent === key)
  const shape = (node: RoadmapNode) => ({
    title: node.title,
    ...(node.body === '' ? {} : { text: node.body }),
    ...(node.resources.length === 0
      ? {}
      : { resources: node.resources.map(({ title, url }) => ({ title, url })) }),
  })
  return {
    title: outline.title,
    description: outline.roadmap.description,
    blocks: nodes
      .filter((node) => node.kind === 'main')
      .map((main) => ({
        ...shape(main),
        topics: childrenOf(main.key).map((topic) => {
          const subtopics = childrenOf(topic.key).map(shape)
          return { ...shape(topic), ...(subtopics.length === 0 ? {} : { subtopics }) }
        }),
      })),
  }
}

/** The rules every editing tool follows, as the model must act on them. */
const EDIT_RULES = [
  '- Leia antes de editar: a ferramenta de leitura dá uma "Revisão"; mande-a no campo revision da edição. Se o arquivo mudou desde a leitura (por exemplo, a pessoa editou no app), a edição é recusada e nada muda: leia de novo e refaça.',
  '- A versão anterior de cada arquivo substituído vai para a lixeira do cofre (no app: Notas › Lixeira; "Restaurar" a põe ao lado da atual, sem substituir nada). Nada é apagado de vez.',
  '- As mesmas conferências da criação valem para a edição, e o arquivo é relido depois de gravado.',
]

function roadmapGuide(): string {
  return [
    '# Roadmap (create_roadmap)',
    '',
    'Um roadmap é um mapa de estudo em árvore: uma sequência de blocos principais, na ordem em que se estuda, e os tópicos de cada bloco. Ele vira um arquivo em tracks/ que o app mostra em Roadmaps.',
    '',
    `- blocks: de ${String(OUTLINE_LIMITS.minBlocks)} a ${String(OUTLINE_LIMITS.maxBlocks)} blocos principais, na ordem de estudo.`,
    `- Cada bloco: title (curto, até seis palavras, sem numeração), text opcional (uma ou duas frases, parágrafo simples: sem títulos "##" e sem itens de lista), topics (até ${String(TOOL_LIMITS.topicsPerBlock)}; de 2 a 6 costuma ser o bom), resources e references.`,
    `- Cada tópico: os mesmos campos, e subtopics (até ${String(TOOL_LIMITS.subtopicsPerTopic)}; um subtópico não tem subtópicos).`,
    `- No total, até ${String(MAX_ROADMAP_NODES)} blocos, tópicos e subtópicos.`,
    `- resources: até ${String(TOOL_LIMITS.resourcesPerBlock)} por bloco, { title, url, note? }, só endereços http:// ou https:// que você tem certeza de que existem (documentação oficial, livros abertos); na dúvida, nenhum.`,
    `- references: até ${String(TOOL_LIMITS.referencesPerBlock)} por bloco, { path } ou { title } de algo que já está no cofre (nota, aula, curso, problema, roadmap), com note opcional. Use list_courses, get_course e list_roadmaps para achar caminhos e títulos; um nome que não existe é recusado com sugestões.`,
    `- category: opcional, um só nome sem "/" (até ${String(CATEGORY_LIMITS.maxNameLength)} caracteres); prefira uma que vault_overview já lista.`,
    '- Títulos repetidos não substituem nada: um roadmap com nome já usado vira "Nome 2".',
    '',
    '## Editar um roadmap (update_roadmap)',
    '',
    ...EDIT_RULES,
    '- get_roadmap mostra a revisão e a chave de cada bloco ("[chave: fundamentos]"). Mande só o que muda: title, description, category (null tira) e/ou blocks.',
    '- blocks é a lista inteira dos blocos que ficam, na ordem, no formato de create_roadmap com "key" em cada bloco, tópico e subtópico mantido. A chave guarda o progresso marcado no app e a posição no mapa; um bloco sem key é novo (ou o de mesmo título, se houver um só).',
    '- Num bloco mantido, text, resources e references deixados de fora ficam como estão; mande [] ou "" para esvaziar.',
    '- Todo bloco atual precisa estar em blocks ou em removeBlocks (as chaves dos que saem); senão a edição é recusada e nada muda.',
    '- O arquivo mantém o nome; trilhas antigas (listas de itens) não são editadas pelo servidor.',
    '',
    'Exemplo (o mesmo que o app mostra quando pede um roadmap a um chat):',
    '',
    '```json',
    JSON.stringify(exampleRoadmap(), null, 2),
    '```',
  ].join('\n')
}

export function formatGuide(): ToolOutput {
  return { text: roadmapGuide() }
}
