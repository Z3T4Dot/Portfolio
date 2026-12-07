// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'Analytics would answer who visits the site and whether they reach the contact page. Every option adds a script, a request to another origin or a server of my own.',
    'The site has no backend and no third-party scripts (ADR-0002, ADR-0008).',
  ],
  decision: [
    'The first version has no analytics. The Cloudflare Pages project, which does not exist yet, will be created without Web Analytics, and the zone without automatic script injection.',
  ],
  alternatives: [
    {
      option: 'Self-hosted Plausible or Umami',
      whyNot:
        'They respect privacy, but they need a server that does not exist today. They stay for when there is a concrete reason to measure.',
    },
    {
      option: 'Cloudflare’s analytics',
      whyNot:
        'It injects a script into the served HTML, which the CSP with hashes would block or which would force opening the policy to a third party.',
    },
  ],
  tradeoffs: {
    gains: ['Nothing tracks the visitor and no cookie banner is needed.', 'The CSP stays free of third parties.'],
    losses: [
      'I do not know how many people visit the site or which paths they follow.',
      'There is no field performance data: real INP is not measured, and in the lab the stand-in is TBT.',
    ],
  },
  consequences: [
    'Content decisions come from guided reviews with people, not from usage data.',
    'The game sends events nowhere.',
    'The performance evidence I publish will come from the lab, with its tool, date and method.',
  ],
  revisitIf: [
    'I need to measure the contact funnel to decide something concrete.',
    'A backend of my own arrives and self-hosted analytics no longer requires a new server.',
  ],
  changes: [],
} satisfies AdrProse
