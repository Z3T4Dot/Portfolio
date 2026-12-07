// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The blueprint set "initial Home JS ≤ 90 KB gzip" as the gate for every change. It was a target threshold, not a measurement, with a rule: if the framework and runtime alone exceeded it, it would be corrected with an ADR, never silently.',
    'On 2026-10-06 I measured it in the spike by adding up the JavaScript Home requests on load (`<script src>`, `<link rel="modulepreload">` and their static imports), compressed with gzip level 9 and brotli quality 11 from Node’s zlib. In framework mode it came to 112.55 KiB gzip and 98.56 KiB brotli. React and React Router were 96% of the gzip size; the app code with the route manifest, about 4.6 KiB. A minimal SPA with the same components weighed 98.14 KiB gzip.',
    'So 90 KB cannot be reached with React 19 and React Router 8, not even as a SPA, and almost everything it measures is framework: the number says nothing about the decisions I make in my code. A gate that always fails ends up ignored.',
  ],
  decision: [
    'I replace that limit with two budgets for Home, measured in brotli-11 on the build: own code, which is all the JavaScript the page requests except the framework, up to 15 KiB; and total JavaScript, up to 115 KiB. The route manifest counts as own code. Gzip-9 is still reported as a reference.',
  ],
  alternatives: [
    {
      option: 'Keep 90 KB gzip',
      whyNot: 'It cannot be reached even as a SPA. The gate would always be red or switched off.',
    },
    {
      option: 'Only raise the total, to the baseline plus a margin',
      whyNot:
        'It does not tell own growth apart from framework growth. 10% of the baseline is more than twice the own code I measured in the spike: the app could triple its JavaScript without the gate noticing.',
    },
    {
      option: 'Budget only the own code',
      whyNot: 'It does not catch a React or React Router update that adds weight.',
    },
    {
      option: 'Change approach to fit in 90 KB (another runtime, islands, no client router)',
      whyNot:
        'It contradicts ADR-0001 and the stack. I never measured how much it would save, and Cyber Ops needs React on the client.',
    },
    {
      option: 'Measure the total in gzip only',
      whyNot: 'It is what most tools report, but according to the spike Pages serves brotli to modern browsers.',
    },
  ],
  tradeoffs: {
    gains: [
      'Budgets that can fail and that point to the cause: my code or the framework.',
      'Figures anchored in a dated measurement and not in a round number.',
    ],
    losses: [
      'Two figures instead of one.',
      'The measuring script has to split chunks by origin: more code and more tests.',
      'The margin on the total is a choice, not a measurement.',
      'Brotli-11 computed at build time is reproducible, but it may not match byte for byte what the CDN serves.',
    ],
  },
  consequences: [
    '`scripts/bundle-report.mjs` records at build time which modules make up each chunk. Rolldown mixes own code and React Router code in the same chunk, so classifying by chunk would give a false number.',
    '`npm run measure` reads the Home HTML, adds up what it requests, splits each mixed chunk in proportion to its own and framework modules, and writes `build/reports/measure.json`. Today it reports whether Home is inside or outside each budget, but it does not fail.',
    'A React or React Router update that breaks the total ceiling does not go in without reviewing this ADR.',
    'The quality evidence of this site publishes both figures with their method and date once they are measured.',
  ],
  revisitIf: [
    'A React or React Router version moves the baseline by more than 10%, in either direction.',
    'Measuring on the preview shows that Pages does not serve brotli.',
    'Mobile Lighthouse fails on JavaScript even though both budgets pass: the ceiling is too high.',
    'Home’s own code gets close to its limit: before raising it, I review what came in and why.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'The draft planned a `scripts/check-bundle.ts` that would fail the build. The code has `scripts/measure.mjs`, which only reports, and `scripts/bundle-report.mjs`, which classifies modules by origin: everything in `src/` is own code and everything in `node_modules` is framework. The budget becomes a gate once CI exists.',
    },
  ],
} satisfies AdrProse
