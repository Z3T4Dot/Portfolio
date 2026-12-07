// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The site shows my work: case studies, a security lab, a game and these pages. None of it needs to store visitor data or answer each request differently.',
    'A backend adds attack surface, operations (updates, backups, monitoring) and cost. On a portfolio I maintain alone, all of that falls on me.',
    'I have a backend sketch in `docs/future/`, marked as planned: a modular monolith on the same origin, under `/api`.',
  ],
  decision: [
    'The first version is a static frontend: prerendered HTML served as files, with no application server, database or runtime secrets. A backend comes in only when a concrete feature needs server-side state.',
  ],
  alternatives: [
    {
      option: 'My own backend from the first version',
      whyNot:
        'No feature of the first version needs it. The backend evidence is already in the case studies; having one just so the portfolio can show it solves no problem of the site.',
    },
    {
      option: 'Logic at the edge (Cloudflare Workers) from the start',
      whyNot:
        'It adds server-side code without a feature that asks for it. If one appears, Workers with Static Assets allows migrating without changing the build artifact.',
    },
  ],
  tradeoffs: {
    gains: [
      'A small attack surface that is easy to name: static files, headers and the build chain.',
      'Nothing to update, back up or monitor on a server.',
      'The free hosting plan is enough: there is no server to pay for.',
    ],
    losses: [
      'There is no contact form, game leaderboard or visit data.',
      'There is no error telemetry or CSP reporting in production: an error in a visitor’s browser goes nowhere.',
      'Game progress does not move from one device to another.',
    ],
  },
  consequences: [
    'Contact goes through a `mailto:` link.',
    'Cyber Ops progress lives in `localStorage`: it is per device and there is no leaderboard.',
    'Errors in production are not observed. The end-to-end tests, which run against the build served locally, make up for part of that.',
    '`VITE_*` variables are embedded in the bundle and are public, so none of them can be a secret.',
    'If a backend arrives, it is served on the same origin under `/api`, without CORS or third-party cookies, and the pages stay prerendered.',
  ],
  revisitIf: [
    'Recruiters do not use the `mailto:` link or ask for a form.',
    'Cyber Ops gets recurring traffic and there are players who would come back for a leaderboard.',
    'Security people ask for runnable proof of identity and authorization that a sanitized case write-up does not give.',
    'A failure lab simulated in the browser falls short of showing the real implementation.',
    'I need to understand the contact funnel to decide something (ADR-0011).',
  ],
  changes: [],
} satisfies AdrProse
