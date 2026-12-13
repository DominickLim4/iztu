import type { ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { defineModule, type AnyModule, type HomeBlockSpec } from './module'
import { createModuleRegistry, loadHomeBlock } from './registry'

// Blocks a module adds to Início, as the registry checks and loads them.

const NONE = { slugs: [], areas: [] }
const Block: ComponentType = () => null

function homeBlock(id: string, overrides: Partial<HomeBlockSpec> = {}): HomeBlockSpec {
  return {
    id,
    label: `Bloco ${id}`,
    order: 35,
    load: () => Promise.resolve({ Block }),
    ...overrides,
  }
}

function withHome(id: string, blocks: readonly HomeBlockSpec[]): AnyModule {
  return defineModule({ id, label: id, home: blocks })
}

describe('Início blocks in the registry', () => {
  it('has no blocks for a set that declares none', () => {
    expect(createModuleRegistry([withHome('blog', [])], NONE).home).toEqual([])
  })

  it('keeps the blocks in the order of the module list, each module in its declared order', () => {
    const blog = withHome('blog', [homeBlock('blog-posts'), homeBlock('blog')])
    const quiet = defineModule({ id: 'quiet', label: 'quiet' })
    const decks = withHome('decks', [homeBlock('decks-due', { order: 5 })])

    const registry = createModuleRegistry([decks, quiet, blog], NONE)

    expect(registry.home.map(({ module, block }) => [module.id, block.id])).toEqual([
      ['decks', 'decks-due'],
      ['blog', 'blog-posts'],
      ['blog', 'blog'],
    ])
    expect(registry.home[0]?.module).toBe(decks)
  })

  it('refuses an id outside the rule the vault keeps', () => {
    for (const id of ['', 'Blog', 'blog_posts', 'blog.posts', '-blog', `blog-${'a'.repeat(36)}`]) {
      expect(() => createModuleRegistry([withHome('blog', [homeBlock(id)])], NONE)).toThrow(
        `module "blog": the block "${id}" must match ^[a-z0-9][a-z0-9-]{0,39}$`,
      )
    }
    expect(() =>
      createModuleRegistry([withHome('blog', [homeBlock(`blog-${'a'.repeat(35)}`)])], NONE),
    ).not.toThrow()
  })

  it('refuses an id that is not the module’s nor starts with "<module>-"', () => {
    for (const id of ['decks', 'blogs', 'blog-', 'posts-blog', 'blogposts']) {
      expect(() => createModuleRegistry([withHome('blog', [homeBlock(id)])], NONE)).toThrow(
        `module "blog": the block "${id}" must be "blog" or "blog-<name>"`,
      )
    }
  })

  it('refuses a block id given twice, within a module or across modules', () => {
    expect(() =>
      createModuleRegistry([withHome('blog', [homeBlock('blog-a'), homeBlock('blog-a')])], NONE),
    ).toThrow('module "blog": the block "blog-a" is declared twice')
    // A module called "blog-a" owns "blog-a" too.
    expect(() =>
      createModuleRegistry(
        [withHome('blog', [homeBlock('blog-a')]), withHome('blog-a', [homeBlock('blog-a')])],
        NONE,
      ),
    ).toThrow('module "blog-a": the block "blog-a" is declared twice')
  })

  it('refuses an id the app keeps for its own blocks', () => {
    expect(() =>
      createModuleRegistry([withHome('today', [homeBlock('today')])], {
        ...NONE,
        blocks: ['study-now', 'today'],
      }),
    ).toThrow('module "today": the block "today" is one of Início’s own')
  })

  it('refuses an order that is not a finite number', () => {
    for (const order of [Number.NaN, Number.POSITIVE_INFINITY, '35']) {
      const block = { ...homeBlock('blog'), order } as unknown as HomeBlockSpec
      expect(() => createModuleRegistry([withHome('blog', [block])], NONE)).toThrow(
        'module "blog": the block "blog" needs a finite order',
      )
    }
  })

  it('refuses an empty label', () => {
    for (const label of ['', '  ']) {
      expect(() =>
        createModuleRegistry([withHome('blog', [homeBlock('blog', { label })])], NONE),
      ).toThrow('module "blog": the block "blog" needs a label')
    }
  })
})

describe('blocks of Início a module inherits from the app', () => {
  // `close-day` was one of Início's own blocks; the vault keeps it in home.blocks, so the module
  // that took the block over declares it as it was, without the '<module>-' of a new block.
  const INHERITED = { ...NONE, inheritedBlocks: { 'close-day': 'day-close' } }

  it('lets the module the app names declare the id it inherits, as it was', () => {
    const heir = withHome('day-close', [homeBlock('close-day'), homeBlock('day-close-extra')])

    const registry = createModuleRegistry([heir], INHERITED)

    expect(registry.home.map(({ module, block }) => [module.id, block.id])).toEqual([
      ['day-close', 'close-day'],
      ['day-close', 'day-close-extra'],
    ])
  })

  it('refuses the inherited id to any other module, even one whose own ids it would fit', () => {
    for (const id of ['blog', 'close']) {
      expect(() =>
        createModuleRegistry([withHome(id, [homeBlock('close-day')])], INHERITED),
      ).toThrow(`module "${id}": the block "close-day" was Início’s own and goes to "day-close"`)
    }
  })

  it('still refuses an id the app does not hand over', () => {
    expect(() =>
      createModuleRegistry([withHome('day-close', [homeBlock('weather')])], INHERITED),
    ).toThrow('module "day-close": the block "weather" must be "day-close" or "day-close-<name>"')
  })

  it('refuses the inherited id declared twice by its heir', () => {
    expect(() =>
      createModuleRegistry(
        [withHome('day-close', [homeBlock('close-day'), homeBlock('close-day')])],
        INHERITED,
      ),
    ).toThrow('module "day-close": the block "close-day" is declared twice')
  })

  it('needs no heir installed: the entry stays in the vault, and nothing shows', () => {
    expect(
      createModuleRegistry([withHome('blog', [homeBlock('blog')])], INHERITED).home,
    ).toHaveLength(1)
  })

  it('refuses a list that keeps an id for the app and hands it over too, or one outside the rule', () => {
    expect(() =>
      createModuleRegistry([], { ...INHERITED, blocks: ['today', 'close-day'] }),
    ).toThrow('the block "close-day" cannot be both one of Início’s own and inherited')
    expect(() =>
      createModuleRegistry([], { ...NONE, inheritedBlocks: { Fechar: 'day-close' } }),
    ).toThrow('the inherited block "Fechar" must match ^[a-z0-9][a-z0-9-]{0,39}$')
  })
})

describe('what a block says of itself', () => {
  it('keeps the line under its name and whether it draws its own frame', () => {
    const block = homeBlock('blog', { description: 'Os posts da semana.', bare: true })
    const [entry] = createModuleRegistry([withHome('blog', [block])], NONE).home
    expect(entry?.block).toMatchObject({ description: 'Os posts da semana.', bare: true })
  })

  it('refuses an empty line under its name', () => {
    for (const description of ['', '  ']) {
      expect(() =>
        createModuleRegistry([withHome('blog', [homeBlock('blog', { description })])], NONE),
      ).toThrow('module "blog": the block "blog" has an empty description')
    }
  })
})

describe('loadHomeBlock', () => {
  it('loads a block once and keeps the result', async () => {
    const load = vi.fn(() => Promise.resolve({ Block }))
    const [entry] = createModuleRegistry(
      [withHome('sonda', [homeBlock('sonda', { load })])],
      NONE,
    ).home
    if (entry === undefined) throw new Error('the block is missing')

    const first = loadHomeBlock(entry)
    expect(loadHomeBlock(entry)).toBe(first)
    expect((await first).Block).toBe(Block)
    expect(loadHomeBlock(entry)).toBe(first)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('forgets a failed load, so the next try loads again', async () => {
    const failure = new Error('offline')
    const load = vi
      .fn<() => Promise<{ Block: ComponentType }>>()
      .mockRejectedValueOnce(failure)
      .mockImplementationOnce(() => {
        throw failure
      })
      .mockResolvedValue({ Block })
    const [entry] = createModuleRegistry(
      [withHome('sonda', [homeBlock('sonda', { load })])],
      NONE,
    ).home
    if (entry === undefined) throw new Error('the block is missing')

    await expect(loadHomeBlock(entry)).rejects.toBe(failure)
    await expect(loadHomeBlock(entry)).rejects.toBe(failure)
    expect((await loadHomeBlock(entry)).Block).toBe(Block)
    expect(load).toHaveBeenCalledTimes(3)
  })
})
