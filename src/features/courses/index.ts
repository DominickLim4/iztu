// The activities written in notes (quiz, exercise, card), loaded on first use: they read YAML,
// which stays out of the first-load bundle. CodeMirror loads later still, with the first exercise
// shown.
import './activities.css'

export { ActivityBlock, type ActivityBlockProps } from './activities/ActivityBlock'
