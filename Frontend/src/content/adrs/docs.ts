// Blueprint 10 §Formato (cada ADR cita su evidencia) y 05 (datos neutrales una sola vez): los documentos
// del repositorio que respaldan los ADRs, por su ruta desde la raíz. Están en español; la etiqueta en
// inglés lo dice.
import type { AdrDocRef } from '../schema'

const doc = (path: string, es: string, en: string): AdrDocRef => ({ path, label: { es, en } })

export const DOCS = {
  readme: doc(
    'docs/blueprint/00-README.md',
    'Blueprint 00: reglas, contrato de autenticidad y decisiones',
    'Blueprint 00: rules, authenticity contract and decisions (in Spanish)',
  ),
  visual: doc(
    'docs/blueprint/03-visual-ux.md',
    'Blueprint 03: visual y UX',
    'Blueprint 03: visual and UX (in Spanish)',
  ),
  technical: doc(
    'docs/blueprint/04-technical-architecture.md',
    'Blueprint 04: arquitectura técnica',
    'Blueprint 04: technical architecture (in Spanish)',
  ),
  content: doc(
    'docs/blueprint/05-content-architecture.md',
    'Blueprint 05: arquitectura de contenido',
    'Blueprint 05: content architecture (in Spanish)',
  ),
  cyberOps: doc('docs/blueprint/09-cyber-ops.md', 'Blueprint 09: Cyber Ops', 'Blueprint 09: Cyber Ops (in Spanish)'),
  quality: doc(
    'docs/blueprint/11-quality.md',
    'Blueprint 11: calidad de ingeniería',
    'Blueprint 11: engineering quality (in Spanish)',
  ),
  seo: doc(
    'docs/blueprint/12-seo.md',
    'Blueprint 12: SEO y descubribilidad',
    'Blueprint 12: SEO and discoverability (in Spanish)',
  ),
  deployment: doc(
    'docs/blueprint/13-deployment.md',
    'Blueprint 13: despliegue',
    'Blueprint 13: deployment (in Spanish)',
  ),
  future: doc(
    'docs/blueprint/14-future.md',
    'Blueprint 14: arquitectura futura',
    'Blueprint 14: future architecture (in Spanish)',
  ),
  spike: doc(
    'docs/spikes/d4-prerender.md',
    'Informe del spike de prerender (2026-10-06)',
    'Prerender spike report, 2026-10-06 (in Spanish)',
  ),
} as const satisfies Record<string, AdrDocRef>
