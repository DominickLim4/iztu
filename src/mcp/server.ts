import { McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import { getCourse, listCourses } from './courses'
import { describeFailure } from './errors'
import { formatGuide } from './format-guide'
import {
  createRoadmapInput,
  formatGuideInput,
  getCourseInput,
  getRoadmapInput,
  listCoursesInput,
  listRoadmapsInput,
  overviewInput,
  updateRoadmapInput,
  type UpdateRoadmapInput,
} from './inputs'
import type { ToolOutput } from './output'
import { vaultOverview } from './overview'
import { updateRoadmap } from './roadmap-update'
import { createRoadmap, getRoadmap, listRoadmaps } from './roadmaps'
import { withVault, type OpenedVault, type VaultSource } from './vault'

// The Iztu MCP server: eight tools over the vault the app uses, as a second writer that reads the
// vault (roadmaps, the courses the person has, problems) and creates and edits roadmaps only over
// the version the model read, keeping the previous version in the vault's trash (see
// second-writer.ts and revision.ts). Since 2026-12-19 it no longer creates nor edits courses or
// lessons (Cursos left the app); it still reads them. Each call finds and opens the vault anew, so a folder
// chosen in the app meanwhile is the one used; calls run one at a time, so two writes of one
// conversation never race each other. Descriptions are written for the model that calls them;
// what the tools answer is short Portuguese text the model can relay to the person.

export const SERVER_NAME = 'iztu'

const INSTRUCTIONS = [
  'Iztu is a personal study app whose data is a folder of Markdown files (the vault).',
  'This server reads the vault (roadmaps, and the courses the person already has, read only), creates roadmaps the app shows at once, and edits existing roadmaps.',
  'It does not create or edit courses or lessons: the app no longer has a Cursos area, and the courses in the vault open in it as notes.',
  'Before creating or editing a roadmap, call format_guide once and follow it; call vault_overview to see the categories in use.',
  'To edit a roadmap, first read it (get_roadmap) and pass the revision it gives: an edit made from an older read is refused, nothing is overwritten unseen, and the previous version goes to the vault trash, where the person can restore it in the app.',
  'It never deletes anything for good, never renames folders or files, and writes nothing outside roadmaps.',
  'Write the content in the language the person uses (Portuguese by default). Answers of the tools are in Portuguese; relay them briefly.',
].join(' ')

const READ = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
}
const CREATE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
}
/** Replaces content that exists (its previous version kept in the trash): clients may confirm. */
const EDIT = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
}

export interface ServerOptions {
  version: string
  /** The clock for the previous versions kept in the trash; the system clock when absent. */
  now?: () => Date
}

function result(output: ToolOutput): CallToolResult {
  const text = output.path === undefined ? output.text : `${output.text}\n\nCaminho: ${output.path}`
  return { content: [{ type: 'text', text }] }
}

function failure(error: unknown): CallToolResult {
  return { content: [{ type: 'text', text: describeFailure(error) }], isError: true }
}

export function createIztuServer(source: VaultSource, options: ServerOptions): McpServer {
  const now = options.now ?? (() => new Date())
  const server = new McpServer(
    { name: SERVER_NAME, title: 'Iztu', version: options.version },
    { instructions: INSTRUCTIONS, capabilities: { tools: {} } },
  )

  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task)
    queue = next.catch(() => undefined)
    return next
  }
  const onVault =
    <I>(task: (vault: OpenedVault, input: I) => Promise<ToolOutput>) =>
    (input: I): Promise<CallToolResult> =>
      serial(() => withVault(source, (vault) => task(vault, input))).then(result, failure)

  server.registerTool(
    'vault_overview',
    {
      title: 'Visão geral do cofre',
      description:
        'Counts what the Iztu vault holds (notes, courses with their lessons and pending lessons, roadmaps, problems) and lists the course and roadmap categories in use. Call it first to learn the vault and to reuse existing roadmap category names.',
      inputSchema: overviewInput,
      annotations: READ,
    },
    onVault((vault) => vaultOverview(vault)),
  )

  server.registerTool(
    'format_guide',
    {
      title: 'Formato de roadmaps',
      description:
        'Explains the format create_roadmap accepts and how update_roadmap edits (revisions, keys to keep, what goes to the trash): limits and an example roadmap. Read it before writing a roadmap; it does not touch the vault.',
      inputSchema: formatGuideInput,
      annotations: READ,
    },
    () => Promise.resolve(result(formatGuide())),
  )

  server.registerTool(
    'list_roadmaps',
    {
      title: 'Listar roadmaps',
      description:
        'Lists the roadmaps of the vault with their path, title, category and number of blocks.',
      inputSchema: listRoadmapsInput,
      annotations: READ,
    },
    onVault((vault) => listRoadmaps(vault)),
  )

  server.registerTool(
    'get_roadmap',
    {
      title: 'Ler um roadmap',
      description:
        'Shows one roadmap as an outline: its blocks in order with their keys, their topics and subtopics, resources and links to vault items, and the revision update_roadmap needs.',
      inputSchema: getRoadmapInput,
      annotations: READ,
    },
    onVault((vault, input: { roadmap: string }) => getRoadmap(vault, input)),
  )

  server.registerTool(
    'create_roadmap',
    {
      title: 'Criar um roadmap',
      description:
        'Creates a new roadmap (a study map: main blocks in study order, each with topics and optional subtopics, web resources and links to notes, lessons or courses already in the vault). It never replaces one: a title in use gets " 2". The file is read back and checked before the answer. Follow format_guide.',
      inputSchema: createRoadmapInput,
      annotations: CREATE,
    },
    onVault(createRoadmap),
  )

  server.registerTool(
    'list_courses',
    {
      title: 'Listar cursos',
      description:
        'Lists the courses the person has in the vault (read only) with their folder, title, category, level and lesson counts (written and pending).',
      inputSchema: listCoursesInput,
      annotations: READ,
    },
    onVault((vault) => listCourses(vault)),
  )

  server.registerTool(
    'get_course',
    {
      title: 'Ler um curso',
      description:
        'Shows a course outline (modules and lessons, marking pending ones), or with "lesson" the text of one lesson. Read only: courses and lessons are not edited through this server.',
      inputSchema: getCourseInput,
      annotations: READ,
    },
    onVault((vault, input: { course: string; lesson?: string | undefined }) =>
      getCourse(vault, input),
    ),
  )

  server.registerTool(
    'update_roadmap',
    {
      title: 'Editar um roadmap',
      description:
        'Changes an existing roadmap: title, category, description and blocks, checked as create_roadmap checks them. First call get_roadmap and pass its revision. With blocks, give all the blocks as they should be, each kept block with its "key" (fields left out of a kept block stay as they were); list removed keys in removeBlocks. Refused if the roadmap changed since it was read; the previous version goes to the vault trash. The file keeps its name.',
      inputSchema: updateRoadmapInput,
      annotations: EDIT,
    },
    onVault((vault, input: UpdateRoadmapInput) => updateRoadmap(vault, input, now())),
  )

  return server
}
