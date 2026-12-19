import { describe, expect, it } from 'vitest'
import { readRoadmap } from '@/vault/roadmap-format'
import { OUTLINE_LIMITS } from '@/vault/roadmap-outline'
import { exampleRoadmap, formatGuide } from './format-guide'
import { createRoadmapInput, updateRoadmapInput } from './inputs'
import { createRoadmap } from './roadmaps'
import { memoryVault, sourceOf } from './testing/memory-vault'
import { withVault } from './vault'

describe('format_guide', () => {
  it('states the limits the validators use', () => {
    const { text } = formatGuide()
    expect(text).toContain(
      `de ${String(OUTLINE_LIMITS.minBlocks)} a ${String(OUTLINE_LIMITS.maxBlocks)} blocos`,
    )
  })

  it('explains roadmaps only: the server no longer writes courses', () => {
    const { text } = formatGuide()
    expect(text).toContain('# Roadmap')
    expect(text).not.toContain('# Curso')
    for (const tool of ['create_course', 'write_lesson', 'add_lesson', 'update_course']) {
      expect(text).not.toContain(tool)
    }
  })

  it('shows an example create_roadmap accepts and writes as the app reads it', async () => {
    const example = exampleRoadmap()
    const input = createRoadmapInput.parse(example)
    expect(formatGuide().text).toContain(JSON.stringify(example, null, 2))

    const fs = await memoryVault()
    const result = await withVault(sourceOf(fs), (vault) => createRoadmap(vault, input))
    const read = readRoadmap((await fs.readText(result.path ?? '')).text)
    expect(read.format).toBe('roadmap')
    expect(read.roadmap.nodes.filter((node) => node.kind === 'main')).toHaveLength(
      example.blocks.length,
    )
  })

  it('explains update_roadmap, naming the fields its schema takes', () => {
    const { text } = formatGuide()
    expect(text).toContain('update_roadmap')
    for (const field of ['revision', 'blocks', 'removeBlocks']) {
      expect(text).toContain(field)
      expect(updateRoadmapInput.shape).toHaveProperty(field)
    }
    expect(text).toContain('Notas › Lixeira')
  })
})
