// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'Everything on the site is classified on three axes: existence (real, experiment or planned), the source of every number (measured, from the repository or simulated) and confidentiality (public, sanitized or confidential). What is real and what is planned never share a list.',
    'Much of my work was done for clients and is published sanitized. A publishing mistake is not fixed by a rollback: the content stays in the git history.',
    'An editorial rule that depends on me remembering fails without warning.',
  ],
  decision: [
    'The contract is part of each entity’s type in `src/content/schema.ts`, and what the type cannot express is checked by tests and by the postbuild step. `Metric` does not compile without `source`, and a case study cannot be `planned` or `confidential`.',
    "Every entity has `publication: 'draft' | 'published'`. Published indexes, routes, the sitemap and links come only from what is published.",
  ],
  alternatives: [
    {
      option: 'Keep it as an editorial rule, reviewed by hand before publishing',
      whyNot: 'It depends on memory and attention on every change. A check that cannot fail protects nothing.',
    },
    {
      option: 'Hide drafts in the interface',
      whyNot:
        'The draft would still travel in the HTML, in the `.data` files or in the JavaScript. For it not to be published, it cannot exist in the build.',
    },
  ],
  tradeoffs: {
    gains: [
      'A number without a source or a planned case study does not compile.',
      'A draft does not reach production by accident: the build fails.',
    ],
    losses: [
      'More types and more tests to maintain for each new kind of content.',
      'Some rules live in tests and not in types, so they depend on the tests being run.',
    ],
  },
  consequences: [
    '`content.test.ts` checks unique slugs, both languages, descriptions, diagrams, dates and that no published index contains a draft.',
    'The postbuild fails if a draft’s route, a sitemap entry, a link or the draft’s title appears in `build/client`, and also if any of the development-only marks get there.',
    'A piece of data I do not have yet is `Pending`: development shows a notice, production renders nothing, and a launch build fails if any contact detail is still pending.',
    'Today the tests run when I run them. The CI that would make them required on every change does not exist yet.',
  ],
  revisitIf: [
    'A rule of the contract cannot be expressed in types or tests and is left as a manual review.',
    'Maintaining the checks costs more than the risk they cover.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'Blueprint 10 said the contract is checked at build time. Today types are checked by `npm run typecheck`, content integrity by `npm test` and drafts by the postbuild step of `npm run build`. Without CI, the first two block nothing on their own.',
    },
  ],
} satisfies AdrProse
