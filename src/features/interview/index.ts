// Entrevistas: timed trainings for technical interviews, a few questions then a coding challenge,
// drawn from the app's own bank (./bank) and, when asked, from the vault's Questões and Problemas.
// Each finished training is an `ext` event of the log ('interview.session'); nothing is written in
// the vault. The app knows it by its declaration, which is light; the screen, the engine and the
// bank load on first use.
export { interviewModule, type InterviewLocation } from './module'
