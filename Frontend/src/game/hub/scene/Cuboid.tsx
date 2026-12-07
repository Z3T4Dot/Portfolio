// Dirección del hub de Cyber Ops (2026-10-19): un ortoedro de CSS 3D (caras de <div>, sin imágenes ni SVG
// escalados: se ven nítidas a cualquier distancia). Medidas y posición salen de SOLIDS (solids.ts) y las
// pone el CSS por [data-solid] (Room.module.css), nunca un style inline (CSP). Cada cara toma su tinta de
// variables del sólido (--c, --c-front, --c-top…) y puede llevar contenido (una pantalla, notas, texto).
import type { ReactNode } from 'react'
import styles from './Cuboid.module.css'
import { SOLIDS, type Face, type GroupId, type SolidId } from './solids'

export interface CuboidProps {
  /** Qué sólido es: fija medidas, posición, caras y tintas. */
  id: SolidId
  /** Contenido por cara (p. ej. la pantalla en el frente de un monitor). */
  face?: Partial<Record<Face, ReactNode>> | undefined
  /** Estado para el CSS (data-state), p. ej. el de un LED. */
  state?: string | undefined
}

export function Cuboid({ id, face, state }: CuboidProps) {
  return (
    <div className={styles.solid} data-solid={id} data-state={state}>
      {SOLIDS[id].faces.map((side) => (
        <div key={side} className={`${styles.face ?? ''} ${styles[side] ?? ''}`} data-face={side}>
          {face?.[side]}
        </div>
      ))}
    </div>
  )
}

/** Un grupo con su articulación (GROUPS): lo de adentro se mide desde ahí y gira con él. */
export function Group({ id, children, state }: { id: GroupId; children: ReactNode; state?: string | undefined }) {
  return (
    <div className={styles.group} data-group={id} data-state={state}>
      {children}
    </div>
  )
}
