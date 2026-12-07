// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'Motion affects the experience, the JavaScript weight and accessibility. The starting rule was that something moves only if it answers an action or shows a real change of state.',
    'What I needed (underlines, buttons, disclosures and the route change) fits in CSS transitions and in the browser’s View Transitions API.',
  ],
  decision: [
    'I use no animation library. Motion is CSS (transitions, `@keyframes` and scroll-driven animations) plus View Transitions for the route change. With `prefers-reduced-motion: reduce` everything is turned off, the transition between routes included.',
  ],
  alternatives: [
    {
      option: 'Motion, an animation library for React',
      whyNot:
        'It added weight to every page’s JavaScript for effects the site does not need, under a tight JavaScript budget (ADR-0013).',
    },
  ],
  tradeoffs: {
    gains: [
      'No animation JavaScript in the bundle.',
      'A single reduced motion rule, in `base.css`, covers the whole site.',
    ],
    losses: [
      'No layout or physics animations: what CSS cannot do does not get done.',
      'View Transitions and scroll-driven animations depend on browser support. Without it, the page changes with no transition.',
    ],
  },
  consequences: [
    'The route change is a crossfade with blur, the title travels from one page to the next and, when entering a deeper route, the sheet zooms in from where the click happened. `route-transition.ts` sets it up, and it loads after hydration so it does not weigh on Home’s initial JavaScript.',
    'The Home sheets and the blocks of interior pages draw themselves as they enter the screen with `animation-timeline: view()`, with no JavaScript.',
    'In Cyber Ops, the room camera moves with CSS transforms. With reduced motion there are no camera flights: everything is immediate.',
    'Diagrams step through their nodes on their own while they are in view, with a button to pause, and they do not do it with reduced motion.',
  ],
  revisitIf: ['A concrete interaction needs layout or physics animation.'],
  changes: [
    {
      date: '2026-10-19',
      text: 'The route change went from the 150 ms crossfade in blueprint 03 to a crossfade with blur, a shared title and a zoom, in 420 ms.',
    },
    {
      date: '2026-10-20',
      text: 'Blueprint 03 ruled out entrance animations on scroll and motion that does not answer an action. As of 2026-10-20 the code has both: pages animate their blocks as they enter the screen, page titles draw themselves once on load and diagrams step through their nodes on their own. All of it is CSS or can be paused, and none of it runs with reduced motion.',
    },
  ],
} satisfies AdrProse
