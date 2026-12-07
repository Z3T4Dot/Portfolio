// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The first design of Mission 01 ran in real time: packets crossed the screen and were blocked by reflex. A mechanic like that clashes with WCAG 2.2.1 (timing adjustable) and cannot be played with a screen reader.',
    'The original proposal was to offer a mode without a time limit as an accessible equivalent, with the same content and separate scores.',
  ],
  decision: [
    'No mission has a time limit. They are played from the game consoles, reading logs and typing commands, at each player’s pace. Checking each objective reads the state of the simulation, not the clock.',
  ],
  alternatives: [
    {
      option: 'Real time, with an untimed mode as the equivalent',
      whyNot:
        'It was the original proposal. It meant maintaining two modes and two scores, and the real-time mode could not be followed with a screen reader.',
    },
    {
      option: 'Only adjusting the speed',
      whyNot: 'It still asks for reflexes and does not solve screen reader use.',
    },
    {
      option: 'Declaring time as essential',
      whyNot:
        'The missions are about reading and deciding; time is not essential to that, so the WCAG exception does not apply.',
    },
  ],
  tradeoffs: {
    gains: [
      'A single mode to test and a single score.',
      'It can be played end to end with a keyboard and a screen reader, because logs and objectives are text.',
    ],
    losses: ['The game loses its reflex component.'],
  },
  consequences: [
    'Objectives and the close of each mission are announced in a `role="status"` region.',
    'The PC and server installations show a progress indicator that asks for nothing within a given time.',
    'The simulated server clock runs at real speed while the page is visible and pauses when the tab is hidden.',
  ],
  revisitIf: [
    'A new mission needs real time: the untimed mode comes back as the equivalent.',
    'The simulated server clock starts deciding the outcome of a mission.',
  ],
  changes: [
    {
      date: '2026-10-19',
      text: 'Mission 01 was rewritten to be played inside the game, against the simulated server and from the console. Without real time, the untimed mode became the only one and there are no separate scores anymore.',
    },
  ],
} satisfies AdrProse
