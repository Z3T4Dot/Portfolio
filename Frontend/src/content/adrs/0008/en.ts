// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'The surface of a static site is small: there is no server, user data or forms. The real risks are XSS through a dependency or a mistake of mine, the supply chain, leaking confidential information in the public repository and abuse of the deployment pipeline.',
    'React Router in framework mode writes inline scripts on every page, and they change from one route to the next. The framework guide solves the CSP with a `nonce`, which a server generates per request. On a static site, a fixed nonce protects nothing.',
  ],
  decision: [
    "The CSP uses hashes. The postbuild step walks every HTML file with a parser, computes the `sha256` of each executable inline script and writes one rule per route with its policy into `_headers`. The base is `default-src 'self'`, with `object-src`, `frame-src`, `worker-src` and `media-src` set to `'none'`, plus `base-uri 'none'`, `form-action 'none'` and `frame-ancestors 'none'`, and no `'unsafe-inline'`.",
    'There are no third-party scripts, fonts are served from the same origin and no variable that reaches the client is a secret.',
  ],
  alternatives: [
    {
      option: 'A per-request `nonce`',
      whyNot: 'It needs a server to generate it on every response, and this site has none.',
    },
    {
      option: 'CSP in `<meta http-equiv>`',
      whyNot:
        'Header scanners do not see it and `frame-ancestors` cannot be declared there. It stays as the fallback if the one-CSP-per-response test fails on the preview.',
    },
    {
      option: "`default-src 'none'`",
      whyNot:
        'With it, Firefox blocks the `_.data` prefetch that `<Link prefetch="intent">` makes, because that request falls under `default-src`. I saw it in the spike; that is why the base is `\'self\'` and the rest is closed with explicit directives.',
    },
    {
      option: 'Trusted Types',
      whyNot:
        'During client navigation, React assigns `innerHTML` to the JSON-LD in `<Meta>`: Chromium and Firefox block it and the app stops responding. It stays out while the JSON-LD is emitted that way.',
    },
    {
      option: "`'strict-dynamic'`",
      whyNot:
        "All the JavaScript comes from the same origin, so `'self'` plus the hashes is enough and easier to read.",
    },
    {
      option: 'Google Fonts at runtime',
      whyNot:
        'It would be a third party on every visit, a looser CSP and less privacy. The fonts come from Fontsource packages with a pinned version, and Vite serves them with a hash in the file name.',
    },
  ],
  tradeoffs: {
    gains: [
      "An injected script that is not on the hash list does not run, and there is no `'unsafe-inline'` for scripts or styles.",
      'The headers are generated from code and can be tested locally with `wrangler pages dev`.',
    ],
    losses: [
      'One CSP rule per route in `_headers`, with the Cloudflare Pages rule limit.',
      'Without a reporting endpoint, CSP violations in production go unseen. Only the end-to-end tests catch them.',
      'Any third party I want to add (analytics, a video, a widget) has to go through this decision.',
    ],
  },
  consequences: [
    'Each page rule removes the global CSP with `! Content-Security-Policy` before declaring its own, because Cloudflare joins repeated values with a comma and two CSPs intersect.',
    'The postbuild fails if `_headers` goes over 90 rules or if a line goes over 2000 characters.',
    'The `/*` rule carries `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Frame-Options` and HSTS at its first stage (`max-age=86400`), plus `X-Robots-Tag: noindex` until launch.',
    'ESLint forbids inline `style` and `dangerouslySetInnerHTML`, and Vite does not inline assets as `data:` (`assetsInlineLimit: 0`).',
    '`upgrade-insecure-requests` is only emitted when the origin is https: on `http://localhost`, WebKit would request the assets over https.',
    'The test that every response carries exactly one CSP passed locally. On a real Cloudflare Pages preview it is still pending, because the site is not deployed.',
  ],
  revisitIf: [
    'The one-CSP-per-response test fails on the real preview: the CSP moves to `<meta>` and I record it here.',
    'A third party is needed, such as analytics, a video or an external service.',
    'The way the JSON-LD is emitted changes and Trusted Types becomes possible again.',
    'A backend arrives that can receive CSP reports.',
  ],
  changes: [
    {
      date: '2026-10-06',
      text: "After the spike, the template went from `default-src 'none'` to `default-src 'self'` with explicit `'none'` directives, and Trusted Types was left out of the first version.",
    },
    {
      date: '2026-10-19',
      text: "Cyber Ops gains sound. Audio is synthesized with Web Audio, and the only files (`/voice/`) are requested with `fetch` and decoded, with no `<audio>` and no workers, so `media-src 'none'` and `worker-src 'none'` do not change. `_headers` adds a cache rule for `/voice/*`.",
    },
  ],
} satisfies AdrProse
