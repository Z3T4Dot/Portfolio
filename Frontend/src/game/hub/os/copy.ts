// Blueprint 09 G10 (ES y EN lado a lado) y G11 (texto de sistema en inglés): textos del instalador del
// SO ficticio. Tres clases de texto:
// - Sistema (firmware y marcas del log): inglés en ambos idiomas, como un log real (G11).
// - Interfaz (osCopy): en el idioma de la página.
// - Voz del SO (osSays): en el idioma que el jugador elige para OpsOS en el paso 2; la página no cambia.
// §1.4: nombre genérico, sin marcas reales. Ronda 5 (contrato §1): el PC instala SIN red (solo tiene
// wifi y se conecta después, desde el escritorio): ningún texto da una IP ni menciona el servidor.
import type { L10n, Locale } from '../../core/types'
import { DISK_GB, PC_NET, type KeyboardId, type NetChoice, type PartId, type StepId, type TaskId } from './model'

/** Rellena `{clave}` en un texto ya traducido; una clave sin valor queda a la vista. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match))
}

/** Nombre del SO ficticio: genérico, sin marca (§1.4). */
export const OS_NAME = 'OpsOS 1.0'

// ------------------------------------------------------------------------------------- Sistema (G11)

export type Tone = 'dim' | 'ok' | 'accent'

export interface BootLine {
  readonly text: string
  readonly tone?: Tone
}

const row = (device: string, detail: string): BootLine => ({ text: `${device.padEnd(7)}${detail.padEnd(22)}ok` })

/** Arranque tipo POST: firmware simulado, en inglés en ambos idiomas. */
export const BOOT_LINES: readonly BootLine[] = [
  { text: 'OpsBIOS v1.0 · simulated hardware', tone: 'dim' },
  row('CPU0', 'ops-8 virtual core'),
  row('RAM', '16384 MB memory check'),
  row('DISK0', `${DISK_GB} GB ssd`),
  // El PC no tiene puerto de cable: su única tarjeta es la del wifi, y todavía sin conexión.
  row(PC_NET.iface.toUpperCase(), 'wifi · no carrier'),
  { text: 'Boot from install media…', tone: 'accent' },
  { text: `${OS_NAME} installer loaded.`, tone: 'ok' },
]

/** Marcas del log de instalación (sistema). */
export const LOG_MARK = { done: '[ ok ]', run: '[ .. ]' } as const

/** Estado de wlan0 como lo diría `ip link` (sistema, G11). */
export const IFACE_STATE = 'DOWN · NO-CARRIER'

/** Cada idioma, en su propio idioma (no se traduce). */
export const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = { es: 'Español', en: 'English' }

// ------------------------------------------------------------------------------------- Interfaz

export const osCopy = {
  frame: { es: `Instalador de ${OS_NAME}`, en: `${OS_NAME} installer` },
  simulated: { es: 'Simulado', en: 'Simulated' },
  simulatedMore: { es: 'nada se instala en tu equipo', en: 'nothing is installed on your computer' },
  cancel: { es: 'Volver a la sala', en: 'Back to the room' },

  stepsLabel: { es: 'Pasos de la instalación', en: 'Installation steps' },
  stepOf: { es: 'Paso {n} de {total}', en: 'Step {n} of {total}' },
  stepDone: { es: 'completado', en: 'done' },
  steps: {
    boot: { es: 'Arranque', en: 'Boot' },
    welcome: { es: 'Idioma', en: 'Language' },
    disk: { es: 'Disco', en: 'Disk' },
    network: { es: 'Red', en: 'Network' },
    user: { es: 'Usuario', en: 'User' },
    install: { es: 'Instalación', en: 'Install' },
    done: { es: 'Listo', en: 'Done' },
  } satisfies Record<StepId, L10n>,

  titles: {
    boot: { es: 'Arranque del sistema', en: 'System boot' },
    welcome: { es: `Te damos la bienvenida a ${OS_NAME}`, en: `Welcome to ${OS_NAME}` },
    disk: { es: 'Elige dónde instalar', en: 'Choose where to install' },
    network: { es: 'Conexión de red', en: 'Network connection' },
    user: { es: 'Crea tu usuario', en: 'Create your user' },
    install: { es: `Instalando ${OS_NAME}`, en: `Installing ${OS_NAME}` },
    done: { es: `${OS_NAME} está listo`, en: `${OS_NAME} is ready` },
  } satisfies Record<StepId, L10n>,

  actions: {
    back: { es: 'Atrás', en: 'Back' },
    next: { es: 'Siguiente', en: 'Next' },
    install: { es: 'Instalar', en: 'Install' },
    skip: { es: 'Saltar', en: 'Skip' },
    continue: { es: 'Continuar', en: 'Continue' },
    restart: { es: 'Reiniciar', en: 'Restart' },
  },

  boot: {
    prompt: { es: 'Pulsa Enter para instalar', en: 'Press Enter to install' },
  },

  welcome: {
    lede: {
      es: 'Un asistente corto para instalar un sistema operativo ficticio en el PC del escritorio. Nada de esto toca tu equipo real.',
      en: 'A short wizard that installs a fictional operating system on the PC on the desk. None of this touches your real computer.',
    },
    language: { es: 'Idioma del sistema', en: 'System language' },
    languageHint: {
      es: 'Solo cambia los textos de OpsOS; esta página sigue en español.',
      en: 'It only changes what OpsOS itself says; this page stays in English.',
    },
    preview: { es: 'OpsOS dirá:', en: 'OpsOS will say:' },
    keyboard: { es: 'Distribución del teclado', en: 'Keyboard layout' },
    keyboardHint: {
      es: 'De adorno: tu teclado real no cambia.',
      en: 'Just for show: your real keyboard stays the same.',
    },
    keyboards: {
      latam: { es: 'Español (Latinoamérica)', en: 'Spanish (Latin America)' },
      es: { es: 'Español (España)', en: 'Spanish (Spain)' },
      us: { es: 'Inglés (EE. UU.)', en: 'English (US)' },
      uk: { es: 'Inglés (Reino Unido)', en: 'English (UK)' },
    } satisfies Record<KeyboardId, L10n>,
  },

  disk: {
    caption: { es: 'Disco 0 · {size} GB (simulado)', en: 'Disk 0 · {size} GB (simulated)' },
    mode: { es: 'Cómo usar el disco', en: 'How to use the disk' },
    all: { es: 'Usar todo el disco', en: 'Use the whole disk' },
    allHint: {
      es: '32 GB para el sistema y el resto para tus datos.',
      en: '32 GB for the system and the rest for your data.',
    },
    keep: { es: 'Dejar 32 GB libres', en: 'Leave 32 GB free' },
    keepHint: {
      es: 'Por si después quieres instalar otra cosa.',
      en: 'In case you want to install something else later.',
    },
    parts: {
      system: { es: 'Sistema', en: 'System' },
      data: { es: 'Datos', en: 'Data' },
      free: { es: 'Libre', en: 'Free' },
    } satisfies Record<PartId, L10n>,
    encrypted: { es: 'cifrado', en: 'encrypted' },
    encrypt: { es: 'Cifrar el disco', en: 'Encrypt the disk' },
    encryptHint: {
      es: 'Si alguien se lleva el disco, sin tu clave no puede leer nada.',
      en: "If someone walks off with the disk, they can't read a thing without your key.",
    },
  },

  network: {
    lede: {
      es: 'OpsOS encontró una tarjeta de red inalámbrica. Este PC no tiene puerto de red con cable: solo wifi.',
      en: 'OpsOS found a wireless network card. This PC has no wired network port: wifi only.',
    },
    iface: { es: 'Interfaz', en: 'Interface' },
    ifaceKind: { es: 'inalámbrica', en: 'wireless' },
    state: { es: 'Estado', en: 'State' },
    stateValue: { es: 'Sin conexión', en: 'Not connected' },
    address: { es: 'Dirección IP', en: 'IP address' },
    addressValue: {
      es: 'Ninguna: la da el router cuando te conectas',
      en: 'None: the router hands one out when you connect',
    },
    seen: { es: 'Redes wifi a la vista', en: 'Wifi networks in range' },
    choice: { es: 'Cómo conectar este PC', en: 'How to connect this PC' },
    choices: {
      later: { es: 'Conectar más tarde', en: 'Connect later' },
      wired: { es: 'Red con cable', en: 'Wired network' },
    } satisfies Record<NetChoice, L10n>,
    choiceHints: {
      later: {
        es: 'Sin conexión por ahora: podrás conectarte al wifi desde el escritorio, con la app Wifi. La clave está en el tablero de la sala.',
        en: "No connection for now: you can join the wifi from the desktop, with the Wifi app. The password is on the room's board.",
      },
      wired: {
        es: 'No disponible: este PC no tiene puerto de red con cable.',
        en: 'Not available: this PC has no wired network port.',
      },
    } satisfies Record<NetChoice, L10n>,
    note: {
      es: 'La instalación no necesita red: todo lo que hace falta viene en el medio de instalación.',
      en: 'The installation needs no network: everything it needs is on the install media.',
    },
  },

  user: {
    lede: {
      es: 'Es el nombre con el que entrarás a OpsOS en este PC.',
      en: "It's the name you'll use to sign in to OpsOS on this PC.",
    },
    label: { es: 'Nombre del operador', en: 'Operator name' },
    hint: {
      es: 'De 3 a 16 caracteres: letras sin tilde (a–z), números, guion (-) o guion bajo (_).',
      en: '3 to 16 characters: letters without accents (a–z), digits, hyphen (-) or underscore (_).',
    },
    errEmpty: { es: 'Escribe un nombre.', en: 'Type a name.' },
    errShort: { es: 'Muy corto: usa al menos 3 caracteres.', en: 'Too short: use at least 3 characters.' },
    errLong: { es: 'Muy largo: usa como mucho 16 caracteres.', en: 'Too long: use 16 characters at most.' },
    errChars: { es: 'Hay caracteres que no se admiten: {chars}.', en: "Some characters aren't allowed: {chars}." },
    quote: { es: '«{char}»', en: '“{char}”' },
    space: { es: 'espacio', en: 'space' },
    prompt: { es: 'Tu prompt será', en: 'Your prompt will be' },
  },

  install: {
    progress: { es: 'Progreso de la instalación', en: 'Installation progress' },
    wait: {
      es: 'Tarda unos segundos. «Saltar» la termina ya.',
      en: 'It takes a few seconds. “Skip” finishes it right away.',
    },
    log: { es: 'Registro de la instalación', en: 'Installation log' },
    complete: { es: 'Instalación completa. Pulsa «Continuar».', en: 'Installation complete. Press “Continue”.' },
  },

  done: {
    lede: { es: 'Al reiniciar se abre el escritorio de OpsOS.', en: 'Restarting opens the OpsOS desktop.' },
    summary: { es: 'Resumen', en: 'Summary' },
    user: { es: 'Usuario', en: 'User' },
    language: { es: 'Idioma del sistema', en: 'System language' },
    keyboard: { es: 'Teclado', en: 'Keyboard' },
    disk: { es: 'Disco', en: 'Disk' },
    diskEncrypted: { es: '{size} GB, cifrado', en: '{size} GB, encrypted' },
    diskPlain: { es: '{size} GB, sin cifrar', en: '{size} GB, not encrypted' },
    network: { es: 'Red', en: 'Network' },
    networkValue: {
      es: '{iface}, sin conexión (conéctate al wifi desde el escritorio)',
      en: '{iface}, not connected (join the wifi from the desktop)',
    },
  },
} as const

// ------------------------------------------------------------------------------------- Voz del SO

/** Lo que dice OpsOS, en el idioma elegido en el paso 2 (no en el de la página). */
export const osSays = {
  hello: {
    es: 'Hola. Soy OpsOS y voy a preparar este PC.',
    en: "Hi. I'm OpsOS and I'll get this PC ready.",
  },
  tasks: {
    copy: { es: 'Copiando archivos del sistema', en: 'Copying system files' },
    encrypt: { es: 'Cifrando el disco', en: 'Encrypting the disk' },
    user: { es: 'Creando el usuario {user}', en: 'Creating the user {user}' },
    network: {
      es: 'Configurando {iface}: sin conexión por ahora',
      en: 'Configuring {iface}: not connected for now',
    },
    tools: {
      es: 'Instalando la terminal, el navegador y la Guía de OpsOS',
      en: 'Installing the terminal, the browser and the OpsOS Guide',
    },
    bootloader: { es: 'Instalando el cargador de arranque', en: 'Installing the boot loader' },
    cleanup: { es: 'Limpiando archivos temporales', en: 'Cleaning up temporary files' },
  } satisfies Record<TaskId, L10n>,
  finished: {
    es: 'Todo listo, {user}. Al entrar, conéctate al wifi desde el escritorio.',
    en: 'All set, {user}. Once in, join the wifi from the desktop.',
  },
} as const

/** Valores de las plantillas de la voz del SO que no dependen del jugador. */
export const OS_VALUES = { iface: PC_NET.iface, host: PC_NET.hostname } as const

/** Lista de caracteres no admitidos, entre comillas del idioma; el espacio se nombra. */
export function listChars(chars: readonly string[], locale: Locale): string {
  return chars
    .map((char) => fill(osCopy.user.quote[locale], { char: /\s/.test(char) ? osCopy.user.space[locale] : char }))
    .join(', ')
}
