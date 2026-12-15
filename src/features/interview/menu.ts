import type { ModuleMenu } from '@/kernel'
import { interviewStrings } from './strings'
import type { InterviewLocation } from './places'

// The training's menu in the menu bar: a new training, the questions last missed. Loaded when the
// bar is shown, never with ./module.

export const menu: ModuleMenu<InterviewLocation> = {
  entries: (context) => [
    context.item('interview-start', interviewStrings.menu.start, { view: 'start' }),
    context.item('interview-review', interviewStrings.menu.review, { view: 'review' }),
  ],
}
