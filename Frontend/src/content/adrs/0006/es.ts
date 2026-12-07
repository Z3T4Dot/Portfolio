// Blueprint 10 §Formato, 00 D2, 03 §Reglas de animación y §Microinteracciones, 04 §Stack (Motion como
// alternativa) y el código al 2026-10-20: styles/base.css (cambio de ruta y movimiento reducido),
// features/site/route-transition.ts, features/site/SiteShell.module.css y features/home/*.module.css
// (animaciones ligadas al scroll), components/diagram (recorrido) y game/hub/scene (cámara). Texto fuente.
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El movimiento afecta la experiencia, el peso del JavaScript y la accesibilidad. La regla de partida fue que algo se mueve solo si responde a una acción o muestra un cambio de estado real.',
    'Lo que necesitaba (subrayados, botones, desplegables y el cambio de ruta) cabe en transiciones de CSS y en la API de View Transitions del navegador.',
  ],
  decision: [
    'No uso librería de animación. El movimiento es CSS (transiciones, `@keyframes` y animaciones ligadas al scroll) más View Transitions para el cambio de ruta. Con `prefers-reduced-motion: reduce` se anula todo, también la transición entre rutas.',
  ],
  alternatives: [
    {
      option: 'Motion, una librería de animación para React',
      whyNot:
        'Sumaba peso al JavaScript de cada página para efectos que el sitio no necesita, con un presupuesto de JavaScript ajustado (ADR-0013).',
    },
  ],
  tradeoffs: {
    gains: [
      'Nada de JavaScript de animación en el bundle.',
      'Una sola regla de movimiento reducido, en `base.css`, cubre todo el sitio.',
    ],
    losses: [
      'Sin animaciones de layout ni física: lo que CSS no puede hacer, no se hace.',
      'Las View Transitions y las animaciones ligadas al scroll dependen del soporte del navegador. Sin soporte, la página cambia sin transición.',
    ],
  },
  consequences: [
    'El cambio de ruta es un fundido con desenfoque, el título viaja de una página a la otra y, al entrar a una ruta más honda, la hoja se acerca desde donde se hizo clic. Lo prepara `route-transition.ts`, que se carga después de hidratar para no pesar en el JavaScript inicial de Home.',
    'Las hojas de la Home y los bloques de las páginas interiores se dibujan al entrar en pantalla con `animation-timeline: view()`, sin JavaScript.',
    'En Cyber Ops, la cámara de la sala se mueve con transformaciones de CSS. Con movimiento reducido no hay vuelos: todo es inmediato.',
    'Los diagramas recorren sus nodos solos mientras están a la vista, con un botón para pausar, y no lo hacen con movimiento reducido.',
  ],
  revisitIf: ['Una interacción concreta necesita animación de layout o física.'],
  changes: [
    {
      date: '2026-10-19',
      text: 'El cambio de ruta pasó del fundido de 150 ms del blueprint 03 a un fundido con desenfoque, título compartido y acercamiento, en 420 ms.',
    },
    {
      date: '2026-10-20',
      text: 'El blueprint 03 prohibía las animaciones de entrada al hacer scroll y el movimiento que no responde a una acción. Al 2026-10-20 el código tiene las dos cosas: las páginas animan sus bloques al entrar en pantalla, los títulos de página se dibujan una vez al cargar y los diagramas recorren sus nodos solos. Todo es CSS o se pausa, y nada de eso corre con movimiento reducido.',
    },
  ],
} satisfies AdrProse
