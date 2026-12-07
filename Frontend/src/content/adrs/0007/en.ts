// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The site has content pages, a game, shared components and build scripts. If any module can import any other, the boundaries fade over time.',
    'In the backend platform I designed at work, architecture tests in CI enforced the boundaries between modules. I wanted the same here, at the scale of a frontend.',
  ],
  decision: [
    'The code is organized in layers with dependencies that go one way only. `routes/` joins URL, content and page; each folder in `features/` is one page feature and does not import another feature; `game/` is self-contained; `components/` knows nothing about the app; `content/` only imports types from `schema.ts`, and `lib/` imports nothing from the app.',
    'ESLint checks it with `no-restricted-imports`.',
  ],
  alternatives: [
    {
      option: 'Keep the boundaries as a convention',
      whyNot:
        'Nothing stops anyone from crossing them, and the problem shows up late, when code already depends on the crossing.',
    },
    {
      option: 'Separate packages in a workspace',
      whyNot:
        'They would give harder boundaries, but for a site this size they add build and versioning configuration without a problem that calls for it.',
    },
  ],
  tradeoffs: {
    gains: [
      'An import that crosses layers fails in lint, not in a review.',
      'The game comes in only through a dynamic import from its route, so its code does not travel to the rest of the site.',
    ],
    losses: [
      'The configuration generates one rule per layer and per folder depth, because imports are relative.',
      'What two features need to share has to move down to `components/` or `lib/`, even if only those two use it.',
    ],
  },
  consequences: [
    '`npm run lint` fails on any warning (`--max-warnings 0`).',
    'Tests may cross layers, and no app file can import the test fixtures.',
    'Today lint runs when I run it. Requiring it on every pull request depends on the CI, which does not exist yet.',
  ],
  revisitIf: [
    'The site grows to the point of needing separate packages.',
    'A rule blocks a reasonable change more than once: the boundary is in the wrong place.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'Blueprint 04 said a violation breaks CI. There is no CI configured: today the rule is checked by `npm run lint` locally. The code also adds two layers 04 did not have: `hooks/`, which only imports `lib/`, and `seo/`, which reads content and i18n but never the interface.',
    },
  ],
} satisfies AdrProse
