// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'Every component of the site needs styles, and the visual system has to look the same in the light and dark themes, with a single accent color.',
    'The CSP does not allow `style` attributes in the prerendered HTML, so styles have to live in CSS files.',
  ],
  decision: [
    'Styles are CSS Modules, next to each component. Colors, type, spacing, radii and motion are CSS variables in `src/styles/tokens.css`, and components use only those tokens, never a hex value.',
  ],
  alternatives: [
    {
      option: 'Tailwind v4',
      whyNot:
        'I would write faster, but the tokens would be duplicated in `@theme` and the MDX would fill up with classes.',
    },
  ],
  tradeoffs: {
    gains: [
      'The tokens are the source of truth for the design, and the code reads like a design system.',
      'No styling dependency.',
    ],
    losses: [
      'I write more CSS by hand than I would with utility classes.',
      'The dark palette appears twice in `tokens.css`, once for the system preference and once for the visitor’s choice, because CSS does not allow sharing that block.',
    ],
  },
  consequences: [
    '`tokens.test.ts` fails if the two copies of the dark palette drift apart, and it measures text contrast in both themes.',
    'ESLint forbids the `style` attribute. What is dynamic in the game is applied on the client through the CSSOM, which the CSP allows.',
    'Changing the visual direction is mostly a matter of changing values in `tokens.css`.',
  ],
  revisitIf: [
    'Writing styles quickly matters more than keeping the tokens in one place, for example if the site adds many new pages.',
  ],
  changes: [
    {
      date: '2026-10-16',
      text: 'The M1 Cyanotype visual direction changed the values in `tokens.css`: a blue blueprint palette and sharp corners (radii went to 0). The decision and the mechanism stay the same.',
    },
  ],
} satisfies AdrProse
