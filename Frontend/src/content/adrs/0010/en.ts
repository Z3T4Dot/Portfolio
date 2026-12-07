// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The build produces a static folder with a `_headers` file that carries one CSP per route. The host has to apply those headers, serve a real 404 in each language and allow going back quickly.',
    'The site is not deployed yet. I test it locally with `wrangler pages dev`, which reads the same `_headers` and `_redirects` files.',
  ],
  decision: [
    'The site will be served from Cloudflare Pages, as a direct upload project: CI builds, checks and uploads the folder with `wrangler pages deploy`. I do not use the host’s Git integration, which publishes every push without looking at the checks.',
  ],
  alternatives: [
    {
      option: 'Netlify',
      whyNot:
        'It supports `_headers` and previews in a very similar way, but its free plan runs on credits and the site can be paused if they run out.',
    },
    {
      option: 'Vercel',
      whyNot:
        'The Hobby plan is for personal, non-commercial use only, and the headers live in `vercel.json`, with more dependence on the provider.',
    },
    {
      option: 'GitHub Pages',
      whyNot:
        'It does not allow custom headers: the CSP would go in `<meta>`, with no `frame-ancestors` and no HSTS of its own. A portfolio that talks about security cannot be served that way.',
    },
    {
      option: 'My own VPS with Docker and Caddy',
      whyNot:
        'It would show server operations, but for a static site it is complexity without a problem to solve, and the headers would be written twice, in two formats.',
    },
  ],
  tradeoffs: {
    gains: [
      '`_headers` per route, which is what the CSP with hashes requires.',
      'Pages serves the nearest `404.html` with a 404 status, so each language has its own 404 without extra rules.',
      'Branch previews with automatic `noindex`, and instant rollback without rebuilding.',
      'Leaving is cheap: the artifact is a folder and two text files in the same format Netlify uses.',
    ],
    losses: [
      'A maximum of 100 rules in `_headers`; the postbuild fails above 90.',
      'Some Cloudflare zone features inject scripts or rewrite HTML, such as email obfuscation or Rocket Loader, and they have to stay off.',
      'Registrar, DNS and hosting sit in a single account.',
    ],
  },
  consequences: [
    'Before the first production deploy, a real preview has to confirm that every response carries one CSP, that 404 pages return 404 and that the headers match those of `wrangler pages dev`.',
    'Locally, wrangler adds `Access-Control-Allow-Origin: *` to every response. It is still unknown whether Pages does the same and, if so, whether to remove it.',
    'The deploy token will have a single permission (edit Pages projects) and will live in GitHub environments, one for previews and one for production.',
    'The Pages project will not use Cloudflare’s analytics (ADR-0011).',
  ],
  revisitIf: [
    'Logic is needed at the edge: the site moves to Workers with Static Assets, without changing the artifact.',
    'Cloudflare stops maintaining Pages.',
    'The number of routes brings `_headers` close to the rule limit.',
  ],
  changes: [],
} satisfies AdrProse
