// Blueprint 10 §Formato, 04 §Responsabilidades y reglas de dependencia y el código al 2026-10-20
// (eslint.config.js: no-restricted-imports por capa y profundidad). Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El sitio tiene páginas de contenido, un juego, componentes compartidos y scripts de build. Si cualquier módulo puede importar cualquier otro, los límites se borran con el tiempo.',
    'En la plataforma de backend que diseñé en mi trabajo, las fronteras entre módulos las hacían cumplir pruebas de arquitectura en CI. Quería lo mismo aquí, a la escala de un frontend.',
  ],
  decision: [
    'El código se organiza en capas con dependencias en un solo sentido. `routes/` une URL, contenido y página; cada carpeta de `features/` es una funcionalidad de página y no importa otra feature; `game/` es autocontenido; `components/` no conoce la app; `content/` solo importa tipos de `schema.ts`, y `lib/` no importa nada de la app.',
    'ESLint lo verifica con `no-restricted-imports`.',
  ],
  alternatives: [
    {
      option: 'Dejar los límites como convención',
      whyNot: 'Nada impide cruzarlos, y el problema aparece tarde, cuando ya hay código que depende del cruce.',
    },
    {
      option: 'Paquetes separados en un workspace',
      whyNot:
        'Darían límites más duros, pero para un sitio de este tamaño suman configuración de build y de versiones sin un problema que lo pida.',
    },
  ],
  tradeoffs: {
    gains: [
      'Una importación que cruza capas falla en el lint, no en una revisión.',
      'El juego entra solo por import dinámico desde su ruta, así que su código no viaja al resto del sitio.',
    ],
    losses: [
      'La configuración genera una regla por capa y por profundidad de carpeta, porque los imports son relativos.',
      'Lo que dos features necesitan compartir tiene que bajar a `components/` o `lib/`, aunque solo lo usen esas dos.',
    ],
  },
  consequences: [
    '`npm run lint` falla con cualquier advertencia (`--max-warnings 0`).',
    'Los tests pueden cruzar capas, y ningún archivo de la app puede importar los fixtures de los tests.',
    'Hoy el lint corre cuando lo ejecuto. Que cada pull request lo exija depende del CI, que todavía no existe.',
  ],
  revisitIf: [
    'El sitio crece al punto de necesitar paquetes separados.',
    'Una regla bloquea más de una vez un cambio razonable: la frontera está mal puesta.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'El blueprint 04 decía que una violación rompe el CI. No hay CI configurado: hoy la regla se verifica con `npm run lint` en local. Además, el código suma dos capas que 04 no tenía: `hooks/`, que solo importa `lib/`, y `seo/`, que lee contenido e i18n pero nunca la interfaz.',
    },
  ],
} satisfies AdrProse
