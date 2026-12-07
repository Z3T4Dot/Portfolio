// Blueprint 09 §3.5: el aviso compacto de éxito. Lee el store de misiones y, cuando una misión llega a
// debrief con resultado, anuncia «Misión completada» aunque el jugador esté en otra ventana (típico: en
// la consola de srv-01 cuando el health check pasa). Accesible: un role="status" anuncia y un diálogo no
// modal con foco ofrece ver el resumen. Se descarta con Escape o con «Cerrar». Lo monta el integrador en
// HubPage. Respeta «reducir movimiento» (sin animación; CSS).
import { useCallback, useEffect, useRef, useState } from 'react'
import { tr, type Locale, type MissionId } from '../../core/types'
import { missionById } from '../missions'
import { missionUi as ui, fillMission as fill } from './content'
import styles from './MissionToast.module.css'
import { useMissionRun } from './useMissionRun'

export interface MissionToastProps {
  locale: Locale
  /** Abrir el resumen (la ventana Misión del escritorio). Lo wirea el integrador. Opcional. */
  onOpenDebrief?: ((id: MissionId) => void) | undefined
}

export function MissionToast({ locale, onOpenDebrief }: MissionToastProps) {
  const run = useMissionRun()
  const [dismissed, setDismissed] = useState<string | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  const key = run?.phase === 'debrief' && run.result ? `${run.id}:${String(run.result.points)}` : null
  const open = key !== null && key !== dismissed

  const close = useCallback(() => {
    if (key) setDismissed(key)
  }, [key])

  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  // El anuncio para lector de pantalla se mantiene montado (role="status" nuevo contenido = anuncio).
  const announce = run?.result
    ? fill(tr(ui.completedShort, locale), { name: tr(missionById(run.id).name, locale) })
    : ''

  return (
    <>
      <p className="visually-hidden" role="status">
        {open ? announce : ''}
      </p>
      {open && run?.result ? (
        <div className={styles.toast} role="dialog" aria-label={tr(ui.completed, locale)} ref={panel} tabIndex={-1}>
          <p className={styles.title}>{tr(ui.completed, locale)}</p>
          <p className={styles.name}>{tr(missionById(run.id).name, locale)}</p>
          <p className={styles.points}>{fill(tr(ui.total, locale), { n: run.result.points })}</p>
          <div className={styles.actions}>
            {onOpenDebrief ? (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  onOpenDebrief(run.id)
                  close()
                }}
              >
                {tr(ui.seeDebrief, locale)}
              </button>
            ) : null}
            <button type="button" className={styles.dismiss} onClick={close}>
              {tr(ui.dismiss, locale)}
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
