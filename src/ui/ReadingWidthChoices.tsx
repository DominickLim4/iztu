import { MenuLabel, MenuRadioGroup, MenuRadioItem } from './Menu'
import { uiStrings } from './strings'

// "Largura do texto" in a "⋯" menu: Confortável or Ampla, the current one checked. One choice on
// the device for every place that reads (the notes and the courses); the place passes the value it
// keeps and what to do on a change, and lays its own column out by it.

/** The two widths of reading: the measure of the notes, or a column open to code and tables. */
export type ReadingWidthChoice = 'comfortable' | 'wide'

const WIDTHS = ['comfortable', 'wide'] as const satisfies readonly ReadingWidthChoice[]

export interface ReadingWidthChoicesProps {
  value: ReadingWidthChoice
  onChange: (width: ReadingWidthChoice) => void
}

/** The group's label and its two radio items, for a menu's content. */
export function ReadingWidthChoices({ value, onChange }: ReadingWidthChoicesProps) {
  const text = uiStrings.readingWidth
  return (
    <>
      <MenuLabel>{text.label}</MenuLabel>
      <MenuRadioGroup<ReadingWidthChoice>
        label={text.label}
        value={value}
        values={WIDTHS}
        onValueChange={onChange}
      >
        <MenuRadioItem value="comfortable" hint={text.comfortableHint}>
          {text.comfortable}
        </MenuRadioItem>
        <MenuRadioItem value="wide" hint={text.wideHint}>
          {text.wide}
        </MenuRadioItem>
      </MenuRadioGroup>
    </>
  )
}
