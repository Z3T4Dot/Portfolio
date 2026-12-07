// Blueprint 05 (prosa por idioma) y 15 F9: traducción de es.ts; cumple AdrProse y dice lo mismo.
// Borrador cuidado hasta la revisión de F9.
import type { AdrProse } from '../../schema'

export const en = {
  context: [
    'Cyber Ops is a simulated security game: the player runs their own server from consoles, detects incidents and brings it back. The mechanic is reading text (logs, requests, command output) and typing commands.',
    'The game has to be testable without a browser, playable with a keyboard and a screen reader, and weightless for the rest of the site. There is no backend (ADR-0002).',
  ],
  decision: [
    'The logic is pure, deterministic TypeScript. The server simulation, the mission engines and the console interpreter take a state and an action and return the new state. They do not read the clock or `Math.random`: time comes in as an action and randomness comes from a seeded RNG (mulberry32) that lives in the state. React only draws.',
    'The views are DOM: HTML, SVG and CSS. The room is a 3D space built with CSS transforms, and every object you can use is an HTML button. Progress is saved only in `localStorage`, and the game loads through a dynamic import from its route.',
  ],
  alternatives: [
    {
      option: 'The logic inside the components',
      whyNot: 'Tests would need a DOM, and the same seed would not guarantee the same game.',
    },
    {
      option: 'A game library',
      whyNot: 'It brings its own model and weight for a game that is mostly text.',
    },
    {
      option: 'Canvas 2D or WebGL',
      whyNot:
        'Reading logs and requests is the mechanic. In the DOM that comes with accessibility, text selection, zoom, translation and the site fonts at no extra cost; with Canvas I would have to build a parallel accessibility tree.',
    },
    {
      option: 'A backend with a leaderboard',
      whyNot: 'It requires a server, moderation and cheat protection, and the first version has no backend.',
    },
    {
      option: 'No persistence',
      whyNot: 'Saving progress is useful and holds no personal data. Losing it on reload adds nothing.',
    },
  ],
  tradeoffs: {
    gains: [
      'Repeatable games: the engine tests run in Node, without a DOM, with the same seed.',
      'The prerendered HTML already has the room and the mission list; saved progress is read after hydration, so the HTML and the first paint match.',
      'The game code does not travel to the other pages.',
    ],
    losses: [
      'One more layer between the engine and the view: external stores that React reads with `useSyncExternalStore`.',
      'Progress is per device and is lost if the browser data is cleared.',
      'A 3D room built with CSS has limits a graphics engine would not have.',
    ],
  },
  consequences: [
    'The game state, the mission in progress, the desktop layout and the sound preference go in separate `localStorage` keys, and they are validated by hand when read. If storage is blocked, the game still works, without saving.',
    'The installers and the desktop are separate chunks, requested when the player enters the PC or the rack.',
    'The simulated server clock runs at real speed while the page is visible and pauses when the tab is hidden.',
    'All game data is simulated and says so. There is no integration with Wazuh or any other service.',
    'ESLint stops `game/` from importing features, content or routes.',
  ],
  revisitIf: [
    'A backend gets built and a leaderboard makes sense.',
    'A view needs more moving elements than the DOM can move smoothly.',
  ],
  changes: [
    {
      date: '2026-10-19',
      text: 'The game was rewritten as a hub: a 3D room in CSS, a desktop with windows and consoles, and a simulated server the missions are played against. The earlier design had three missions, each on its own page. Today there are three playable missions and six more announced as coming.',
    },
    {
      date: '2026-10-19',
      text: 'The game has sound, synthesized with Web Audio, on by default and with a control in the room to turn it off. Nothing plays before a visitor gesture. It replaces the blueprint 09 decision to have no sound in the first version.',
    },
  ],
} satisfies AdrProse
