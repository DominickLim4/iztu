import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { SAMPLE_DECKS, seedDeckSample } from '@/vault/testing/deck-sample'
import { useCardImage } from './card-media'
import { SessionProvider } from './react'
import { createSession } from './session'

// A card's image over a real session: handed over as an object URL (or its problem).

const roots: Root[] = []

afterEach(() => {
  for (const root of roots.splice(0)) root.unmount()
  document.body.replaceChildren()
})

/** Renders `view` inside an open vault holding the sample packs. */
async function mount(view: () => React.ReactNode): Promise<HTMLElement> {
  const platform = createMemoryPlatform()
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('the memory platform always has a vault')
  await createVault(fs, new Date(Date.UTC(2026, 11, 2, 12)))
  await seedDeckSample(fs)
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  await session.open()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  const View = view
  root.render(
    <SessionProvider session={session} storage={platform.storage}>
      <View />
    </SessionProvider>,
  )
  return container
}

function Image({ refPath }: { refPath: string }) {
  const image = useCardImage(SAMPLE_DECKS.python, refPath)
  if (image.status === 'ready') {
    return <img data-testid="out" src={image.url} data-type={image.type} alt="" />
  }
  return <p data-testid="out">{image.status === 'problem' ? image.problem.code : image.status}</p>
}

async function out(container: HTMLElement, done: (element: Element) => boolean) {
  await expect
    .poll(
      () => {
        const element = container.querySelector('[data-testid="out"]')
        return element !== null && done(element)
      },
      { timeout: 5000 },
    )
    .toBe(true)
  const element = container.querySelector('[data-testid="out"]')
  if (element === null) throw new Error('nothing shown')
  return element
}

describe('useCardImage', () => {
  it('hands an image over as an object URL with its type, and a problem in words', async () => {
    const container = await mount(() => <Image refPath="media/saida.png" />)
    const image = await out(container, (e) => e.tagName === 'IMG')
    expect(image.getAttribute('src')).toMatch(/^blob:/)
    expect(image.getAttribute('data-type')).toBe('image/png')
    const url = image.getAttribute('src') ?? ''
    roots.pop()?.unmount()
    // Gone with the screen: the URL no longer loads.
    await expect(fetch(url)).rejects.toThrow()

    const svg = await mount(() => <Image refPath="media/capa.svg" />)
    expect((await out(svg, (e) => e.tagName === 'IMG')).getAttribute('data-type')).toBe(
      'image/svg+xml',
    )
    const missing = await mount(() => <Image refPath="media/nada.png" />)
    expect((await out(missing, (e) => e.textContent === 'missing')).textContent).toBe('missing')
    const outside = await mount(() => <Image refPath="../fora.png" />)
    expect((await out(outside, (e) => e.textContent === 'path')).textContent).toBe('path')
  })
})
