// Blueprint 09 G10 (ES y EN lado a lado) y G11 (texto de sistema en inglés), dirección del hub de
// 2026-10-19: textos del instalador de srv-01 en el portátil del rack. Dos clases de texto:
// - Sistema (arranque, marcas del registro, pasos del plan en plan.ts): inglés en ambos idiomas, como
//   lo imprimiría un instalador en modo texto real. La vista lo marca lang="en" en la página en español.
// - Interfaz (setupCopy): en el idioma de la página. Cada opción dice en una línea POR QUÉ importa.
// §1.4: nombre genérico, sin marcas; direcciones de la red del laboratorio (RFC 1918) y dominio .test.
import type { L10n } from '../../../core/types'
import { SERVER_GATEWAY, SERVER_IP, SERVER_PREFIX } from '../engine'
import { HOSTNAME_MAX } from './plan'

/** Rellena `{clave}` en un texto ya traducido; una clave sin valor queda a la vista. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}

// ------------------------------------------------------------------------------------- Sistema (G11)

/** Nombre del instalador ficticio: genérico, sin marca (§1.4). */
export const SETUP_NAME = 'srv-setup 1.0'

/** Lo que imprime la consola serie al arrancar desde el medio de instalación (simulado). */
export const BOOT_LINES: readonly string[] = [
  `${SETUP_NAME} · text-mode installer · simulated`,
  'rack A · slot 1 · console: laptop on serial port (115200 8N1)',
  'disks: sda 480 GB ssd · sdb 480 GB ssd',
  `nic0: link up 1 Gb/s · lab network 10.0.9.0/${String(SERVER_PREFIX)}`,
  'no operating system found on sda: starting installer',
]

/** Marcas del registro de la instalación (sistema). */
export const LOG_MARK = { done: '[  OK  ]', run: '[ .... ]' } as const

/** La dirección de srv-01 como la imprime el instalador. */
export const ADDRESS_TEXT = `${SERVER_IP}/${String(SERVER_PREFIX)} · gw ${SERVER_GATEWAY}`

// ------------------------------------------------------------------------------------- Interfaz

export type ChoiceStep = 'role' | 'raid' | 'ssh' | 'firewall'
export type OptionId = 'all-in-one' | 'web' | 'api' | 'raid1' | 'none' | 'keys' | 'password' | 'on' | 'off'

export interface OptionText {
  readonly label: L10n
  /** Una línea: por qué elegirla (o por qué no). */
  readonly why: L10n
}

const option = (label: L10n, why: L10n): OptionText => ({ label, why })

export const OPTIONS: Readonly<Record<OptionId, OptionText>> = {
  'all-in-one': option(
    { es: 'Todo en uno', en: 'All-in-one' },
    {
      es: 'web, api, base de datos y caché en la misma máquina: lo más simple para un laboratorio.',
      en: 'web, api, database and cache on the same machine: the simplest setup for a lab.',
    },
  ),
  web: option(
    { es: 'Web', en: 'Web' },
    {
      es: 'Afinado para servir páginas: más trabajadores para web y caché.',
      en: 'Tuned to serve pages: more workers for web and cache.',
    },
  ),
  api: option(
    { es: 'API', en: 'API' },
    {
      es: 'Afinado para la lógica y los datos: más memoria para api y base de datos.',
      en: 'Tuned for logic and data: more memory for api and the database.',
    },
  ),
  raid1: option(
    { es: 'RAID 1, espejo', en: 'RAID 1, mirror' },
    {
      es: 'Los dos discos guardan lo mismo: si uno se muere, el servidor sigue funcionando.',
      en: 'Both disks hold the same data: if one dies, the server keeps running.',
    },
  ),
  none: option(
    { es: 'Sin RAID', en: 'No RAID' },
    {
      es: 'Un solo disco: más simple, pero si ese disco falla se pierde todo.',
      en: 'A single disk: simpler, but if that disk fails everything is lost.',
    },
  ),
  keys: option(
    { es: 'Solo llaves', en: 'Keys only' },
    {
      es: 'Sin contraseña que adivinar: un ataque de fuerza bruta no tiene nada que probar.',
      en: 'No password to guess: a brute-force attack has nothing to try.',
    },
  ),
  password: option(
    { es: 'Contraseña', en: 'Password' },
    {
      es: 'Cómodo, pero cualquiera en la red puede intentar adivinarla una y otra vez.',
      en: 'Convenient, but anyone on the network can try to guess it again and again.',
    },
  ),
  on: option(
    { es: 'Negar por defecto', en: 'Deny by default' },
    {
      es: 'Todo cerrado salvo lo necesario: 22 (ssh), 80 y 443 (web).',
      en: 'Everything closed except what you need: 22 (ssh), 80 and 443 (web).',
    },
  ),
  off: option(
    { es: 'Apagado', en: 'Off' },
    {
      es: 'Cada puerto queda abierto: un servicio expuesto por error se ve desde toda la red.',
      en: 'Every port stays open: a service exposed by mistake is visible to the whole network.',
    },
  ),
}

/** Lo recomendado en cada paso (se marca en texto, no solo con color). */
export const RECOMMENDED: ReadonlySet<OptionId> = new Set<OptionId>(['all-in-one', 'raid1', 'keys', 'on'])

/** Opciones que dejan el servidor más expuesto: la revisión las repite antes de instalar. */
export const RISKY: ReadonlySet<OptionId> = new Set<OptionId>(['none', 'password', 'off'])

export const setupCopy = {
  frame: { es: 'Portátil del rack · consola de {host}', en: 'Rack laptop · {host} console' },
  simulated: { es: 'Simulado', en: 'Simulated' },
  simulatedMore: { es: 'nada se instala de verdad', en: 'nothing is really installed' },
  keys: {
    es: '↑ ↓ elegir · Enter confirmar · Tab moverse',
    en: '↑ ↓ choose · Enter confirm · Tab move',
  },
  stepOf: { es: 'Paso {n} de {total}', en: 'Step {n} of {total}' },
  recommended: { es: 'recomendado', en: 'recommended' },
  next: { es: 'Siguiente', en: 'Next' },
  back: { es: 'Atrás', en: 'Back' },
  exit: { es: 'Volver a la sala', en: 'Back to the room' },

  boot: {
    title: { es: 'Instalación del servidor', en: 'Server installation' },
    lede: {
      es: 'Este portátil es la consola del servidor del rack. srv-01 todavía no tiene sistema operativo: lo instalas desde aquí, en modo texto. Es otra instalación, distinta de la de tu PC.',
      en: "This laptop is the console of the server in the rack. srv-01 has no operating system yet: you install it from here, in text mode. It's a different installation from your PC's.",
    },
    start: { es: 'Empezar', en: 'Start' },
  },
  hostname: {
    title: { es: 'Nombre del servidor', en: 'Server name' },
    label: { es: 'Nombre de host', en: 'Hostname' },
    hint: {
      es: `Minúsculas, números y guiones; empieza con una letra y hasta ${String(HOSTNAME_MAX)} caracteres.`,
      en: `Lowercase letters, numbers and hyphens; starts with a letter, up to ${String(HOSTNAME_MAX)} characters.`,
    },
    /** Cómo lo verá la red del laboratorio (dominio .test, RFC 2606). */
    fqdn: { es: 'En la red: {host}.{domain}', en: 'On the network: {host}.{domain}' },
    errors: {
      empty: { es: 'Escribe un nombre para el servidor.', en: 'Type a name for the server.' },
      long: {
        es: `Máximo ${String(HOSTNAME_MAX)} caracteres.`,
        en: `${String(HOSTNAME_MAX)} characters at most.`,
      },
      chars: {
        es: 'Solo minúsculas, números y guiones: sin espacios, tildes ni otros signos.',
        en: 'Only lowercase letters, numbers and hyphens: no spaces, accents or other symbols.',
      },
      edge: {
        es: 'Empieza con una letra y no termines con un guion.',
        en: "Start with a letter and don't end with a hyphen.",
      },
    },
  },
  role: {
    title: { es: 'Rol del servidor', en: 'Server role' },
    note: {
      es: 'En los tres corren los cuatro servicios; el rol cambia a cuál le da más recursos.',
      en: 'All three run the four services; the role changes which one gets more resources.',
    },
  },
  raid: {
    title: { es: 'Discos (RAID)', en: 'Disks (RAID)' },
    note: {
      es: 'srv-01 tiene dos discos de 480 GB.',
      en: 'srv-01 has two 480 GB disks.',
    },
  },
  ssh: {
    title: { es: 'Acceso SSH', en: 'SSH access' },
    note: {
      es: 'Así entrarás a srv-01 desde la terminal de tu PC.',
      en: "That's how you'll get into srv-01 from your PC's terminal.",
    },
  },
  firewall: {
    title: { es: 'Firewall', en: 'Firewall' },
    note: {
      es: 'Decide qué puertos de srv-01 se ven desde la red.',
      en: "Decides which of srv-01's ports the network can see.",
    },
  },
  review: {
    title: { es: 'Revisar e instalar', en: 'Review and install' },
    lede: {
      es: 'Esto es lo que se va a instalar (simulado). Puedes volver atrás para cambiarlo.',
      en: 'This is what will be installed (simulated). You can go back to change it.',
    },
    hostname: { es: 'Nombre', en: 'Name' },
    address: { es: 'Dirección', en: 'Address' },
    role: { es: 'Rol', en: 'Role' },
    raid: { es: 'Discos', en: 'Disks' },
    ssh: { es: 'SSH', en: 'SSH' },
    firewall: { es: 'Firewall', en: 'Firewall' },
    risky: {
      es: 'Puedes instalar así, pero el servidor queda más expuesto:',
      en: 'You can install it like this, but the server ends up more exposed:',
    },
    install: { es: 'Instalar', en: 'Install' },
  },
  installing: {
    title: { es: 'Instalando {host}', en: 'Installing {host}' },
    progress: { es: 'Avance', en: 'Progress' },
    percent: { es: '{percent} %', en: '{percent}%' },
    log: { es: 'Registro de la instalación', en: 'Installation log' },
    done: { es: 'hecho', en: 'done' },
    running: { es: 'en curso', en: 'running' },
    background: {
      es: 'La instalación sigue: puedes volver a la sala y mirar el portátil del rack.',
      en: 'The installation keeps going: you can go back to the room and check the rack laptop.',
    },
  },
  ready: {
    title: { es: '{host} listo', en: '{host} ready' },
    lede: {
      es: '{host} ya tiene sistema y responde en {ip} (simulado). Desde el panel lo pruebas, le envías cosas y puedes dañarlo; las misiones se desbloquean.',
      en: '{host} now has a system and answers on {ip} (simulated). From the panel you test it, send it things and can damage it; missions unlock.',
    },
    openPanel: { es: 'Abrir el panel del servidor', en: 'Open the server panel' },
  },
} as const
