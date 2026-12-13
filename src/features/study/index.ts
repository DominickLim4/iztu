// Estudar agora: a guided session over what the vault already has (the reviews due, one problem,
// the next lesson). The session is a pure state machine kept on the device (./loaded); each step is
// done in the screen that exists for it. The app reaches the area by its module (./module); its
// screen and strip load on demand (./wiring).
export { StudyScreen, type StudyScreenProps } from './StudyScreen'
export { StudyStrip, type StudyStripProps } from './StudyStrip'
export { planStudy, type PlanInput, type StudyStep } from './plan'
export {
  REVIEW_BUDGET_MS,
  activeStep,
  advance,
  endStudy,
  ownsFocus,
  parseStudyState,
  progressOf,
  startStudy,
  stepComplete,
  type StudyFacts,
  type StudyState,
} from './session'
export { minutesText, studyStrings } from './strings'
