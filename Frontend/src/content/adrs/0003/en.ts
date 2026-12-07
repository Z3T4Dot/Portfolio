// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The site is in Spanish and English from the start, and I write in Spanish first.',
    'Much of the content is not translated: stack, dates, status, classification, diagrams and slugs. If that data is copied per language, it drifts apart over time.',
    'The language is already in the URL (`/es/`, `/en/`), so the router knows which language to ask for.',
  ],
  decision: [
    'Each entity has its own folder in `src/content/`: neutral data goes once in `meta.ts` and the prose for each language sits side by side. Short texts are `Localized` fields (`{ es, en }`).',
    'Interface messages live in `src/i18n/messages/`: `es.ts` defines the shape and `en.ts` follows it or does not compile. I use no i18n library: a typed helper, `createT`, resolves each key with its parameters.',
  ],
  alternatives: [
    {
      option: 'One tree per language (`content/es/…` and `content/en/…`)',
      whyNot:
        'Whoever translates sees a whole language, but data that is not translated ends up duplicated or split between folders, and checking parity is hard. Adding a project means touching two trees.',
    },
    {
      option: 'Everything in TypeScript objects with `{ es, en }`',
      whyNot:
        'Everything is typed, but long prose inside strings is awkward to write and to review. I use it only for short texts and for short prose with a fixed format.',
    },
    {
      option: 'An i18n library',
      whyNot:
        'The router already gives the language, and the compiler already checks the keys, the parameters and the parity between `es.ts` and `en.ts`. A library would add a dependency to every page’s JavaScript for a problem that is already solved.',
    },
  ],
  tradeoffs: {
    gains: [
      'Each piece of data exists once, both proses sit side by side and parity is checked by the compiler or by a test.',
      'Adding an entity means adding a folder.',
    ],
    losses: [
      'Whoever translates works entity by entity.',
      'Two prose formats live together (MDX and TypeScript), with two ways of checking them.',
    ],
  },
  consequences: [
    'The MDX prose of a case study loads only in the page language, as a deferred chunk.',
    'An MDX file can only use the components on a fixed list and cannot contain `import`: a remark plugin blocks it at build time.',
    'Home gets its labels through the `loader` and not through the interface messages, so that text does not add to the initial JavaScript (ADR-0013).',
  ],
  revisitIf: [
    'The site adds a third language, or someone who translates without reading TypeScript.',
    'The prose in TypeScript grows until it is awkward to review: in that case it moves to MDX without changing its type.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'Blueprint 05 planned MDX for the prose of every entity. Today case studies use MDX, but About and these ADRs use TypeScript (`es.ts` and `en.ts`), because their prose is short and has a fixed format, and that way the compiler checks every field in both languages.',
    },
  ],
} satisfies AdrProse
