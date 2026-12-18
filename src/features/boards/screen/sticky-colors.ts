// The colours of a board's objects. JSON Canvas names six preset colours (1 red to 6 purple); the
// board draws each as one of the theme's named hues, so every theme, custom ones included, gets
// its own six. A sticky note's paper is its hue mixed into the sheet (board-canvas.css, the block
// of sticky colours, does the drawing with color-mix in srgb); the text on it is the theme's text
// colour, which is what has to stay readable (sticky-colors.test.ts checks every theme).

export const PRESETS = ['1', '2', '3', '4', '5', '6'] as const
export type Preset = (typeof PRESETS)[number]

/** The theme token each preset takes its hue from (board-canvas.css's --bc-color-1 … 6). */
export const PRESET_HUE: Readonly<Record<Preset, string>> = {
  '1': 'red',
  '2': 'orange',
  '3': 'yellow',
  '4': 'green',
  '5': 'teal',
  '6': 'purple',
}

/** A sticky note with no colour of its own is this preset's (yellow). */
export const STICKY_DEFAULT: Preset = '3'

export function isPreset(color: string): color is Preset {
  return (PRESETS as readonly string[]).includes(color)
}
