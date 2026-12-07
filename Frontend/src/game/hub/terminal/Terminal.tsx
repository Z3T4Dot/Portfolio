// La terminal del PC (OpsOS) abre una sesión independiente por pestaña. Cada una inicia en ops-pc;
// ssh cambia solo esa pestaña a srv-01 y exit vuelve a su PC. Los efectos de escritorio se comparten.
import { useLayoutEffect, useRef, useState } from 'react'
import { tr, type L10n, type Locale, type MissionId } from '../../core/types'
import { WIFI_SSID } from '../net/wifi'
import { PC_IP, ROUTER_IP } from '../server/sim/catalog'
import type { AppId, Line } from '../shell/engine'
import { ShellView } from '../shell/ShellView'
import shellStyles from '../shell/ShellView.module.css'
import { useHub } from '../state/HubProvider'
import { worldOf } from '../state/store'
import styles from './Terminal.module.css'

export type { AppId } from '../shell/engine'

/** Lo que la terminal entrega al escritorio: abrir una ventana, iniciar una misión o volver a la sala. */
export type Effect =
  | { readonly type: 'open'; readonly app: AppId; readonly url?: string }
  | { readonly type: 'start'; readonly mission: MissionId }
  | { readonly type: 'exit' }

export interface TerminalProps {
  locale: Locale
  onEffect: (effect: Effect) => void
  /** Enfoca el input al montar. */
  focusOnMount?: boolean
}

const COPY = {
  log: { es: 'Salida de la terminal', en: 'Terminal output' },
  input: { es: 'Comando', en: 'Command' },
  simulated: { es: 'Datos simulados', en: 'Simulated data' },
  simulatedMore: { es: '¿Qué significa?', en: 'What does it mean?' },
  bootHelp: {
    es: 'Escribe help para ver qué puedes hacer. La guía está en el navegador: open browser.',
    en: 'Type help to see what you can do. The guide is in the browser: open browser.',
  },
  bootOffline: {
    es: 'Sin red: conecta el wifi (nmcli device wifi connect casa-lab password <clave>, o open wifi). La clave está en el tablero de la sala.',
    en: "No network: connect the wifi (nmcli device wifi connect casa-lab password <password>, or open wifi). The password is on the room's board.",
  },
  newTab: { es: 'Nueva pestaña de terminal', en: 'New terminal tab' },
  closeTab: { es: 'Cerrar Terminal {n}', en: 'Close Terminal {n}' },
  tab: { es: 'Terminal {n}', en: 'Terminal {n}' },
} satisfies Record<string, L10n>

/** Banner del PC. El número de pseudo-terminal identifica cada pestaña. */
export function pcBoot(user: string, online: boolean, terminalId = 1): Line[] {
  return [
    { kind: 'out', text: `OpsOS 1.0 (simulated) · ${user}@ops-pc · pts/${terminalId}`, tone: 'dim' },
    online
      ? { kind: 'out', text: `wlan0: connected to ${WIFI_SSID} · ${PC_IP}/24 via ${ROUTER_IP}`, tone: 'ok' }
      : { kind: 'out', text: 'wlan0: disconnected · Network is unreachable', tone: 'err' },
    { kind: 'hint', text: online ? COPY.bootHelp : COPY.bootOffline },
  ]
}

interface TerminalTab {
  readonly id: number
}

export function Terminal({ locale, onEffect, focusOnMount = false }: TerminalProps) {
  const { snapshot } = useHub()
  const user = snapshot.os.user ?? 'operator'
  const [tabs, setTabs] = useState<readonly TerminalTab[]>([{ id: 1 }])
  const [activeId, setActiveId] = useState(1)
  const nextId = useRef(2)
  const focusOnChange = useRef(false)
  const panels = useRef(new Map<number, HTMLElement>())
  const tabButtons = useRef(new Map<number, HTMLButtonElement>())
  const t = (copy: L10n) => tr(copy, locale)

  useLayoutEffect(() => {
    if (!focusOnChange.current) return
    focusOnChange.current = false
    panels.current.get(activeId)?.querySelector<HTMLInputElement>('[data-autofocus]')?.focus()
  }, [activeId, tabs])

  function addTab() {
    const id = nextId.current++
    focusOnChange.current = true
    setTabs((current) => [...current, { id }])
    setActiveId(id)
  }

  function closeTab(id: number) {
    if (tabs.length === 1) {
      onEffect({ type: 'exit' })
      return
    }
    const nextTabs = tabs.filter((tab) => tab.id !== id)
    if (activeId === id) {
      const oldIndex = tabs.findIndex((tab) => tab.id === id)
      const nextActive = nextTabs[Math.max(0, oldIndex - 1)]
      if (nextActive) {
        focusOnChange.current = true
        setActiveId(nextActive.id)
      }
    } else {
      focusOnChange.current = true
    }
    setTabs(nextTabs)
  }

  function moveTabFocus(currentId: number, key: string) {
    const currentIndex = tabs.findIndex((tab) => tab.id === currentId)
    let nextIndex: number
    if (key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length
    else if (key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    else if (key === 'Home') nextIndex = 0
    else if (key === 'End') nextIndex = tabs.length - 1
    else return
    const next = tabs[nextIndex]
    if (!next) return
    setActiveId(next.id)
    tabButtons.current.get(next.id)?.focus()
  }

  return (
    <div className={styles.terminalTabs}>
      <div
        className={styles.tabStrip}
        role="tablist"
        aria-label={locale === 'es' ? 'Pestañas de terminal' : 'Terminal tabs'}
      >
        {tabs.map(({ id }, index) => {
          const title = t(COPY.tab).replace('{n}', String(index + 1))
          const active = activeId === id
          return (
            <div key={id} className={styles.tab} data-active={active ? '' : undefined}>
              <button
                ref={(element) => {
                  if (element) tabButtons.current.set(id, element)
                  else tabButtons.current.delete(id)
                }}
                id={`terminal-tab-${id}`}
                className={styles.tabSelect}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`terminal-panel-${id}`}
                tabIndex={active ? 0 : -1}
                onKeyDown={(event) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                  event.preventDefault()
                  moveTabFocus(id, event.key)
                }}
                onClick={() => {
                  if (active) return
                  focusOnChange.current = true
                  setActiveId(id)
                }}
              >
                <span aria-hidden="true">⌘</span> {title}
              </button>
              <button
                className={styles.tabClose}
                type="button"
                aria-label={t(COPY.closeTab).replace('{n}', String(index + 1))}
                onClick={() => {
                  closeTab(id)
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )
        })}
        <button
          className={styles.newTab}
          type="button"
          aria-label={t(COPY.newTab)}
          title={t(COPY.newTab)}
          onClick={addTab}
        >
          +
        </button>
      </div>
      {tabs.map(({ id }) => (
        <section
          key={id}
          ref={(element) => {
            if (element) panels.current.set(id, element)
            else panels.current.delete(id)
          }}
          id={`terminal-panel-${id}`}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={`terminal-tab-${id}`}
          hidden={activeId !== id}
        >
          <ShellView
            locale={locale}
            machine="ops-pc"
            user={user}
            console="pc"
            boot={pcBoot(user, worldOf(snapshot).online, id)}
            typewriter
            title={`${user}@ops-pc`}
            barEnd={
              <button
                type="button"
                className={shellStyles.tag}
                onClick={() => {
                  onEffect({ type: 'open', app: 'about' })
                }}
              >
                <span className={shellStyles.tagText}>{t(COPY.simulated)}</span>
                <span className="visually-hidden"> {t(COPY.simulatedMore)}</span>
              </button>
            }
            labels={{ log: COPY.log, input: COPY.input }}
            onExit={() => {
              closeTab(id)
            }}
            onOpen={(app, url) => {
              onEffect(url === undefined ? { type: 'open', app } : { type: 'open', app, url })
            }}
            onStart={(mission) => {
              onEffect({ type: 'start', mission })
            }}
            focusOnMount={focusOnMount && id === 1}
          />
        </section>
      ))}
    </div>
  )
}
