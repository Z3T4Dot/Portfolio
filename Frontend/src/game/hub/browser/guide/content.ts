// Contrato de la ronda 5 (§5): la Guía de OpsOS completa. Este módulo (y las partes que importa) se carga
// con un import() dinámico al abrir la guía (GuideView): no pesa en el bloque del escritorio. Los
// capítulos siguen el orden de CHAPTERS (urls.ts); el test de contenido lo comprueba.
import type { Guide } from './types'
import { access, api, firstSteps, network, terminal } from './part1'
import { backups, deploy, glossary, selfHealing, services } from './part2'
import { defense, dns } from './part3'

export const GUIDE: Guide = {
  intro: {
    es: 'Una guía para aprender cómo funcionan los sistemas mientras juegas: la terminal, la red, el DNS, una API, los servicios de un servidor, cómo defenderlo, desplegar, restaurar y hacer que se levante solo. Está pensada para quien nunca abrió una terminal. Cada comando tiene un botón «Copiar» y lo que deberías ver al ejecutarlo.',
    en: 'A guide to how systems work, learned while you play: the terminal, the network, DNS, an API, a server’s services, how to defend it, deploying, restoring and self-healing. It is written for someone who has never opened a terminal. Every command has a “Copy” button and what you should see when you run it.',
  },
  offline: {
    es: 'La guía viene instalada con OpsOS y vive en el disco del PC: la puedes leer aunque el PC no tenga red.',
    en: 'The guide comes installed with OpsOS and lives on the PC’s disk: you can read it even when the PC has no network.',
  },
  honest: {
    es: 'Todo es simulado: ningún comando se ejecuta de verdad, la red no sale de esta página y las salidas son aproximadas. Lo que sí es real son los nombres de los comandos, el orden de los pasos y por qué existen. Cada capítulo termina diciendo qué simplifica.',
    en: 'Everything is simulated: no command really runs, the network never leaves this page and the outputs are approximate. What is real are the command names, the order of the steps and why they exist. Every chapter ends by saying what it simplifies.',
  },
  chapters: [
    firstSteps,
    terminal,
    network,
    dns,
    api,
    access,
    services,
    defense,
    deploy,
    backups,
    selfHealing,
    glossary,
  ],
}
