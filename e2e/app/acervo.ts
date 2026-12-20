import { ACERVO } from '@/features/sources/acervo'
import { guideText } from '@/vault/sources-format'

// The ready-made collection of Fontes as "Adicionar" in the Acervos panel writes it, for specs that
// need its categories on screen without going through the panel (nothing arrives by itself).

/** Every category of the collection, by its path in the vault. */
export function acervoFiles(): Record<string, string> {
  return Object.fromEntries(
    ACERVO.map((seed, index) => [
      `fontes/${seed.file}.md`,
      guideText(seed, { id: `01J00000000000000000ACV${String(index).padStart(3, '0')}` }),
    ]),
  )
}
