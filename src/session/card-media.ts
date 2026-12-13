import { useEffect, useState } from 'react'
import type { VaultPath } from '@/platform/types'
import { readDeckMedia, type DeckMediaProblem } from '@/vault'
import { imageUrl, revokeImageUrl } from './image-urls'
import { useOpenVault } from './react'

// The images of flashcards, checked, for an <img>. Cards belong to the core, not to the flashcard
// area: a card block can sit in any note, and the review screen shows their images as the pack
// screens do (and may not import the flashcard feature).
//
// Imported as '@/session/card-media' from code loaded on demand only (the flashcard and review
// screens): the checks of a pack's media then stay out of the first load.

/** An image of a card ready for an <img>: an object URL of its checked bytes, or its problem. */
export type CardImage =
  | { status: 'loading' }
  | { status: 'ready'; url: string; type: string }
  | { status: 'problem'; problem: DeckMediaProblem }
  | { status: 'error' }

/**
 * The image `ref` names in the pack (or note folder) `dir`, read with every check of
 * readDeckMedia and handed over as an object URL for an <img> element (never as markup: an SVG
 * shown this way runs no script). The URL is revoked when the image changes or the screen leaves.
 * `version` reads the file again when it changes (a new image under the same name).
 */
export function useCardImage(dir: VaultPath, ref: string | null, version?: unknown): CardImage {
  const vault = useOpenVault()
  const [image, setImage] = useState<{ key: string; value: CardImage } | null>(null)
  const key = `${dir}\n${ref ?? ''}\n${String(version)}`

  useEffect(() => {
    if (ref === null) return
    let current = true
    let url: string | null = null
    readDeckMedia(vault.fs, dir, ref).then(
      (read) => {
        if (!current) return
        if ('problem' in read) {
          setImage({ key, value: { status: 'problem', problem: read.problem } })
          return
        }
        url = imageUrl(read.file.bytes, read.file.type)
        setImage({ key, value: { status: 'ready', url, type: read.file.type } })
      },
      () => {
        if (current) setImage({ key, value: { status: 'error' } })
      },
    )
    return () => {
      current = false
      if (url !== null) revokeImageUrl(url)
    }
  }, [vault, dir, ref, key])

  if (ref === null) return { status: 'loading' }
  return image?.key === key ? image.value : { status: 'loading' }
}
