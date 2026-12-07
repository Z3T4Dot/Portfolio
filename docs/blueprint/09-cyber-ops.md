# 09 · Cyber Ops

**Estado:** borrador para revisión. No se implementa nada hasta que César lo apruebe.
**Fecha:** 2026-10-05.
**Depende de:** 00 (contrato de autenticidad), 02 (rutas y navegación), 03 (sistema visual),
04 (arquitectura técnica), 05 (i18n y modelo de contenido), 08 (Security Lab), 11 (calidad).
**Origina:** tres ADRs (ver §20).

## Resumen

Cyber Ops es un juego corto de tres misiones que funciona como puente narrativo hacia el trabajo
real de César. Cada misión enseña un modo de falla distinto: una entrada que no se valida
(Firewall), una intrusión que hay que encontrar en los logs (Detección) y un servicio que cae por
un cambio razonable (Recuperación). Al final, el juego manda al Security Lab y a los casos de
estudio, donde está lo que sí existe.

Decisiones principales:

- Motor en TypeScript puro, sin DOM ni React, determinista con semilla. React solo dibuja.
- DOM (HTML + SVG), no Canvas: el juego consiste en leer texto (payloads, logs, métricas).
- Solo la Misión 01 corre en tiempo real, y tiene un modo sin límite de tiempo con el mismo contenido.
  Las Misiones 02 y 03 son por turnos; su "tiempo" es simulado y no depende del reloj.
- Todo dato del juego es SIMULADO y se etiqueta en pantalla. No hay integración con Wazuh ni con
  ningún servicio.
- Progreso y mejores puntajes solo en `localStorage`. Sin backend, sin leaderboard.
- Ninguna misión está bloqueada: se recomienda un orden, pero un CTO puede ir directo a la 03.

---

## 1. Propósito y tesis

### 1.1 Qué es y qué no es

| Es | No es |
|---|---|
| Una forma interactiva de mostrar criterio sobre cómo fallan los sistemas | Decoración ni un "easter egg" |
| Un puente hacia el Security Lab y los casos de estudio | Una demo de integración con Wazuh, un SIEM o un WAF |
| Una pieza de ingeniería en sí misma (motor puro, tests deterministas, accesible) | Un juego de reflejos con estética "hacker" |
| Corto: tres misiones que se juegan por separado | Un sistema de puntos, logros o rankings |

La tesis del juego es la frase de cierre (§3.5): **la ingeniería no es solo construir sistemas; es
entender cómo fallan.** Cada misión muestra una forma distinta de fallar, y la misma forma de pensar
que se puede verificar en el trabajo real de César.

### 1.2 Arco narrativo

Un único sistema ficticio (una API de reservas e inventario, sin nombre de marca) atraviesa las
tres misiones. La continuidad hace que el juego se lea como una historia y no como tres minijuegos
sueltos.

| Misión | Momento | Modo de falla | Función (lenguaje común en seguridad y SRE) |
|---|---|---|---|
| 01 Firewall | De noche, el tráfico HTTP llega al gateway | Confiar en la entrada | Prevenir |
| 02 Detección | Esa misma noche, un ataque que no entra por HTTP | Una alerta no es un incidente, y un incidente puede no tener alerta | Detectar y responder |
| 03 Recuperación | Al día siguiente, un deploy rompe el servicio. No hay atacante | La complejidad crea modos de falla | Recuperar |

Transiciones (bilingües, se muestran en el debrief de cada misión como enlace a la siguiente):

| De → a | ES | EN |
|---|---|---|
| 01 → 02 | El firewall filtra lo que entra por HTTP. No todo entra por ahí. | The firewall filters what comes in over HTTP. Not everything does. |
| 02 → 03 | No todos los incidentes tienen un atacante. A veces basta un cambio razonable. | Not every incident has an attacker. Sometimes a reasonable change is enough. |

### 1.3 Qué demuestra cada misión y para quién

Audiencias definidas en la guía de contenido: recruiter de software, empresa de ciberseguridad, CTO.

| Misión | Conocimiento que demuestra | Recruiter de software | Empresa de ciberseguridad | CTO |
|---|---|---|---|---|
| 01 Firewall | Clases de inyección (SQLi, XSS, path traversal, command injection, SSTI, SSRF, NoSQLi, prototype pollution, JWT `alg: none`, Log4Shell), codificación para evadir filtros, falsos positivos, y la idea central: el filtro en el borde compra tiempo, la corrección está en el código | Reconoce temas OWASP y que el juego está bien hecho | Exactitud de los payloads y de cada corrección | El costo del falso positivo (bloquear de más también tumba el servicio) y "la corrección vive en el código" |
| 02 Detección | Evento vs. alerta vs. incidente; triage; pivotar por campos (origen, cuenta, host); IOCs; eventos de autenticación de Windows; fuerza bruta vs. password spraying vs. ataque lento; severidad distinta del nivel de la regla; respuesta proporcional; ajuste de reglas (falsos positivos vs. falsos negativos) | Ve un perfil que va más allá del CRUD | Razonamiento de analista SOC y de detection engineering, con el método de investigación de su laboratorio (el lab no incluye fuerza bruta) | Trade-offs de detección y fatiga de alertas |
| 03 Recuperación | Síntoma vs. causa; mitigar antes de diagnosticar a fondo; correlacionar con cambios (deploys); fallas en cascada (caché → base de datos); acciones contraproducentes (escalar la capa equivocada, reiniciar por reflejo, vaciar la caché); circuit breaker y degradación; postmortem sin culpables | Backend con criterio operativo | Respuesta a incidentes como disciplina | Es la misión pensada para él: operación, prioridades e impacto |
| El juego como pieza | Motor puro y determinista, tests, accesibilidad, presupuesto de rendimiento | Calidad de frontend | — | Criterio de arquitectura (enlazado desde la página de arquitectura del sitio) |

### 1.4 Contrato de autenticidad aplicado al juego

Clasificación del juego según los tres ejes de 00:

| Eje | Valor | Consecuencia |
|---|---|---|
| Existencia | **REAL** (el juego es código que César construyó) | Puede aparecer en Home y en la página de arquitectura |
| Datos | **SIMULADO** (todo: peticiones, logs, métricas, sistemas, niveles de regla) | Etiqueta visible en cada pantalla de misión; nunca un número sin "simulado" cerca |
| Confidencialidad | **PÚBLICO** | Sin nombres de clientes, IPs reales, rutas internas ni datos de Brandex |

Reglas concretas:

1. **Etiqueta permanente.** El encabezado de cada misión muestra el texto "Datos simulados" /
   "Simulated data" (texto, no solo un icono), que enlaza a la explicación del hub (§3.3).
2. **Sin integración aparente.** Ningún texto dice ni insinúa que el juego lee Wazuh, un SIEM o
   tráfico real. La UI de la Misión 02 no usa la marca Wazuh. El vocabulario (evento, alerta,
   incidente, nivel de regla) es genérico de SOC, y el texto puente explica la relación (§7.1).
3. **Nada de lo que el laboratorio no hizo se atribuye al laboratorio.** El laboratorio no simuló
   fuerza bruta (está en su roadmap). El juego lo dice de forma explícita.
4. **Direcciones y dominios reservados.** IPs solo de los rangos de documentación (RFC 5737:
   `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) o privados (RFC 1918, `10.0.0.0/8`) para la
   red interna ficticia. Dominios solo `.example`, `.test` o `.invalid` (RFC 2606). Un test lo
   verifica (§15.4).
5. **Datos reales de seguridad verificados.** IDs de eventos de Windows, técnicas de MITRE ATT&CK y
   correcciones de OWASP se verifican contra la fuente al escribir el contenido, y la fuente queda
   en el campo `ref` del contenido (no se muestra al jugador salvo como "Más información").
6. **Duraciones.** El hub no dice "10 minutos" hasta que haya playtests: ese número sería inventado.
   Después puede mostrarse como MEDIDO ("media de 6 playtests, 2026-xx").

La entrada de contenido del juego en el modelo de 05 lleva `existence: 'real'`,
`data: 'simulated'`, `confidentiality: 'public'` (los nombres exactos de los campos los fija 05).

---

## 2. Decisiones clave

| # | Decisión | Alternativas | Por qué | Costo |
|---|---|---|---|---|
| G1 | Motor puro en TS + vista React | Lógica dentro de componentes; librería de juegos | Tests deterministas sin DOM; el motor no sabe de idioma ni de layout | Una capa más (store/adaptador) |
| G2 | DOM + SVG | Canvas 2D; WebGL | Leer payloads y logs es la mecánica; el DOM da accesibilidad, selección de texto, zoom, traducción de UI y fuentes del sitio sin trabajo extra | Menos margen para cientos de sprites, que no se necesitan (≤ 10 elementos móviles) |
| G3 | Tiempo real solo en M01; M02 y M03 por turnos | Las tres en tiempo real | Investigar y diagnosticar son tareas de lectura; el reloj real las convierte en juegos de reflejos y choca con WCAG 2.2.1 | M02 y M03 se sienten menos "arcade" (es lo buscado) |
| G4 | Modo "sin límite de tiempo" en M01 | Solo tiempo real; solo ajustar velocidad | Equivalente accesible (lectores de pantalla, motricidad, reduced motion) y modo cómodo en móvil | Dos modos que probar; mejores puntajes separados |
| G5 | RNG con semilla (mulberry32) guardado en el estado | `Math.random` | Partidas repetibles: tests, Playwright, reproducir un bug con `?seed=` | Ninguno relevante |
| G6 | Paso fijo de simulación (1000/60 ms) en M01 | `dt` variable con tope de 50 ms (prototipo) | La misma semilla produce la misma secuencia de aparición a 30, 60 o 144 Hz | Un acumulador de tiempo en el bucle |
| G7 | Posiciones fuera de React (escritura directa de `--x`) | Re-render de React en cada frame | React solo renderiza cambios estructurales; el live region y el HUD no se re-renderizan 60 veces por segundo | Un registro de refs por paquete |
| G8 | Progreso solo en `localStorage` | Backend; sin persistencia | V1 no tiene backend (00); guardar el mejor puntaje es útil y no contiene datos personales | El progreso es por dispositivo |
| G9 | Sin bloqueo de misiones | Desbloqueo en orden | Un visitante con poco tiempo debe poder ir directo a la misión que le interesa | Algunos jugarán fuera de orden; las transiciones lo toleran |
| G10 | Contenido del juego tipado, con ES y EN lado a lado (`L10n`) | Diccionarios separados por idioma | El compilador impide un texto sin traducir; el contenido narrativo se traduce por bloque | Archivos de contenido más largos |
| G11 | API y logs del sistema ficticio en inglés | Rutas en español (catálogo actual) | El payload es código: no se traduce ni se duplica (regla de 00). El inglés es la convención en código y es el idioma real de los logs de Windows | Cambiar el catálogo actual (§6.11). Pregunta abierta Q2 |
| G12 | ~~Sin sonido en V1~~ **Reemplazada (2026-10-19, César):** sonido encendido por defecto, con una estación en la sala que lo apaga (nota abajo) | Efectos de sonido | ~~Autoplay, accesibilidad y alcance; no aporta a la tesis~~ César lo pidió de forma explícita | ~~Menos "feedback" sensorial~~ Un motor de audio que mantener y clips de voz que se regeneran cuando cambia una línea (un test falla si quedan viejos) |

**G12, reemplazada (2026-10-19, César).** El juego tiene sonido, encendido por defecto. Lo que existe
en el código:

- **Sonido sintetizado** con nodos simples de Web Audio (osciladores, filtros, ganancia y ruido
  generado en memoria): un fondo continuo (la sala de noche o la sala con el servidor caído) y
  señales cortas que disparan la interfaz, la terminal, la estación y el estado del hub. Todo suena
  bajo (`game/hub/audio/synth.ts`).
- **La voz del PJ:** susurra lo que le falta al llegar a la sala o al entrar al PC (líneas en
  `game/hub/speech.ts`), una vez por frase. Cada línea es un clip pre-renderizado con un TTS
  neuronal abierto (Kokoro-82M) en `public/voice/`, con su huella en el nombre; se pide con `fetch`
  y se decodifica con Web Audio. Dirección de César del mismo día: "la voz del PJ es genérica, una
  lo más humana posible". `scripts/voice/README.md` anota el contexto: antes la voz salía de
  `speechSynthesis`, que en Brave sobre Windows es la voz SAPI robótica. Si falta el clip, suena la
  voz del sistema (`speechSynthesis`) y, si tampoco hay, un murmullo sintetizado. Mientras habla, el
  ambiente baja.
- **La estación de sonido** de la sala lo apaga y lo prende. La preferencia se guarda en
  `localStorage` (`cyber-ops.sound`) y se lee recién en el cliente.
- **Autoplay:** nada suena antes de un gesto del visitante; el contexto de audio se crea con ese
  gesto. Con la pestaña oculta, el audio se suspende.
- **CSP:** sin `<audio>`, workers ni URIs `data:` o `blob:`, así que `media-src 'none'` y
  `worker-src 'none'` siguen igual (11 §8, ADR-0008). `_headers` agrega caché larga para `/voice/*`.

---

## 3. Estructura y flujo global

> **Reescrita (2026-10-19, César).** Las misiones ya no son páginas aparte: se juegan DENTRO del juego,
> con las consolas reales y la simulación de srv-01. Lo de abajo reemplaza el diseño de 2026-10-05 (tres
> rutas con briefing → partida → debrief). Las secciones §6–§8 bajan al detalle de cada misión y §10
> dice cómo quedan las entradas y salidas al portafolio. El resto del documento (§4, §5, §9, §11–§20)
> sigue vigente salvo donde §6–§8 lo acoten; las partes de §6–§8 que describen motores por turnos en
> páginas propias quedan como antecedente histórico, no como lo que se construye.

### 3.1 Dónde se juega

No hay ruta por misión ni página de misión. Todo ocurre en el hub (`/:lang/cyber-ops/`, id
`cyberOps.hub`), la sala 3D con el PC, el rack y el tablero. Jugar una misión es:

1. Entrar al PC (escritorio OpsOS) y abrir la ventana **Misión**, o pulsar «Jugar» en la lista del
   tablero, que entra al PC y abre esa ventana.
2. Leer el briefing, aceptar y **operar desde las consolas reales** (la terminal del PC, `ssh` a
   srv-01, la consola local del rack): leer logs, filtrar en el borde con `ufw`, desplegar con
   `ops-deploy`, restaurar con `ops-restore`, etc. La misión nunca sustituye la consola por botones.
3. Cuando el estado de la simulación cumple los objetivos, la misión lo detecta, da los puntos y
   muestra el cierre **dentro del juego**. El jugador sigue en la sala: puede volver al escritorio,
   empezar la siguiente o salir a la sala.

Rutas que desaparecen (antes en §3.1): `cyber-ops/firewall`, `cyber-ops/detection`,
`cyber-ops/recovery` y `cyber-ops/ending`. El único id de ruta del juego es `cyberOps.hub`. El
parámetro `?seed=` deja de usarse (la semilla de las misiones sale del estado del hub, §4.6 y G5).

### 3.2 Máquina de estados de una misión

La misión vive en un estado propio, pequeño y persistente (localStorage `cyber-ops.mission`,
`missions/store.ts`, §9), separado del estado del hub (`cyber-ops.hub`): así no hay que tocar el store
compartido. Solo guarda qué misión está en curso y su fase; los objetivos se recalculan en cada render
leyendo la simulación.

```text
sala/escritorio ──Jugar──▶ briefing(m) ──Empezar──▶ playing(m) ──objetivos cumplidos──▶ debrief(m)
       ▲                        │                       │                                   │
       │                        └──Cerrar──────────────►┤◄──Abandonar──────────────────────┤
       │                                                ▼                                   ├─Siguiente─▶ briefing(m+1)
       └──Volver a la sala / al escritorio ◄────────────┴───────────────────────────────────┘
```

- **Empezar** monta el escenario en la simulación (§3.4) y pasa a `playing`. A partir de ahí la misión
  observa, no dirige: el jugador actúa con las consolas y la misión lee los efectos.
- **playing → debrief** es automático: cuando los objetivos obligatorios están verdes, la misión
  cierra, despacha `mission/completed` al hub (puntos) y muestra el debrief. No hay botón «Enviar».
- **Abandonar** deja la misión sin terminar (el tablero la pinta en amarillo, `mission/started`); el
  escenario que montó en la simulación queda tal cual (es el servidor del jugador: lo que pasó, pasó).
- La misión no bloquea nada del juego: con la ventana cerrada, el jugador sigue operando srv-01; al
  reabrirla, los objetivos reflejan lo que hizo mientras tanto (se leen de la simulación).
- Cambiar de idioma recarga la ruta y vuelve a montar la ventana; el estado persistido se conserva
  (misión en curso y fase), los objetivos se recalculan. Es aceptable y se documenta como limitación.

### 3.3 El tablero y la lista de misiones (hub)

Dos vistas de lo mismo, con los mismos colores (§BoardView y `MissionsApp`): completada en verde, en
progreso en amarillo, sin completar en rojo; «Próximamente» para las seis que aún no existen.

- El **tablero de la sala** (madera, en 3D) muestra las nueve misiones por color, lo que falta para
  jugar y la clave del wifi. Es panorama, no control: no se juega desde ahí.
- La **lista de misiones** (`MissionsApp`) aparece en dos sitios: en la sección bajo la sala del hub
  (prerenderizada) y como ventana del escritorio. Cada fila lleva número, nombre, resumen, recompensa
  y estado en texto (no solo color, 1.4.1). «Jugar» ya no es un enlace: es un botón que llama a
  `onStart(id)`. Desde la sección de la sala, entra al PC y abre la ventana Misión; desde el
  escritorio, abre la ventana directamente. Las misiones 04–09 muestran «Próximamente» sin botón.
- La traba de siempre se mantiene: sin sistema en el PC, sin wifi, con srv-01 sin instalar o caído, no
  se puede jugar, y se dice por qué con texto y la lista de lo que falta (consecuencia del juego, no un
  candado; G9).
- El orden es recomendación. El botón principal («Jugar» destacado) va en la primera misión jugable
  que aún no se completó.

### 3.4 Briefing, montaje y debrief comunes

Las tres misiones comparten la misma estructura dentro de la ventana Misión.

**Briefing** (fase `briefing`): título, 2–3 frases de la situación, qué está en juego y qué está
**simulado** (etiqueta permanente, §1.4). Lista, en texto, los objetivos que se van a perseguir y las
herramientas de consola que se usarán (con `<kbd>` y comandos copiables que existen en §4 del contrato
de la ronda). Botón «Empezar».

**Montaje** (al pulsar «Empezar», `missions/sim-adapter.ts`): la misión pone a srv-01 en la situación
inicial del escenario, de forma determinista (semilla del hub, G5) y despachando acciones de la
simulación (`{ type: 'sim', ... }`), nunca tocando el estado a mano. El montaje es honesto: el briefing
dice qué se montó («llega una oleada de peticiones», «tu servidor recibió este despliegue hace cinco
minutos»). Lo que el motor de la simulación todavía no sabe hacer se pide al integrador (una sola
acción de montaje por escenario) y vive detrás del adaptador, en un solo sitio.

**Objetivos en vivo** (fase `playing`): una lista con casillas (texto + icono, no solo color) que se
marcan solas cuando la simulación cumple cada objetivo. Los objetivos comprueban EFECTOS, no comandos
tecleados: «srv-01 ya no acepta la oleada en el borde» se verifica mirando las reglas de `ufw` y el
access.log, no si el jugador escribió exactamente `ufw deny from …`. Hay objetivos obligatorios (hacen
falta para completar) y opcionales (suman puntos). Pistas a pedido (`<details>`), que restan unos
puntos la primera vez que se abren.

**Debrief** (fase `debrief`), dentro del juego, con la misma estructura en las tres:

1. **«Misión completada»** (o «sin terminar» si se abandona), con el desglose de puntos: cuánto por
   cada objetivo y el total que se suma al marcador del hub.
2. **Qué pasó**: la explicación específica de la misión (el modo de falla, §6.12, §7.8, §8.7).
3. **La idea**: la frase tesis de la misión.
4. **La transición**: la frase puente a la misión siguiente (§1.2), dentro del juego.
5. **Lo real** (opcional): 1–2 enlaces de salida al portafolio (§10), presentados como «salir del
   juego», con la nota que distingue simulado de real. No son obligatorios para seguir.
6. **Navegación**: «Siguiente misión» (monta la siguiente en la misma ventana), «Volver al escritorio»
   y «Volver a la sala».

Si la última acción que cierra la misión ocurre mientras el jugador está en otra ventana (típico: en la
consola de srv-01 cuando el health check pasa), un **aviso compacto** (`MissionToast`, §3.5) anuncia
«Misión completada» sin sacarlo de donde está, con un botón para abrir el debrief.

### 3.5 Éxito dentro del juego y cierre

No hay página de cierre (`cyber-ops/ending` desaparece). El «cierre» del juego es el debrief de la
última misión jugada más el marcador de puntos del hub, todo en la sala. Las frases de §1.2 y la tesis
general («La ingeniería no es solo construir sistemas. Es entender cómo fallan.») se muestran en el
debrief y, la tesis, en la sección del hub.

- **`MissionToast`** (export de `missions/`, montado por el integrador en `HubPage`): lee el estado de
  la misión y, al completarse, muestra un aviso accesible (`role="status"` para el anuncio y un diálogo
  con manejo de foco para abrir el debrief) que funciona esté donde esté el jugador. Respeta «reducir
  movimiento» (sin animación de entrada) y se puede descartar con Escape.
- Los puntos son acumulativos y viven en el hub (`points`); las recompensas exactas se afinan después.
  Completar una misión suma sus puntos una sola vez (el store del hub ya lo garantiza).
- No hay botón de pausa global (decisión de César). Lo que se mueve respeta «reducir movimiento».

---

## 4. Arquitectura técnica

### 4.1 Capas

```text
┌────────────────────────── src/game/ ───────────────────────────┐
│ content/   Datos tipados y textos L10n. Sin lógica de juego.   │
│    │ (lo importa)                                              │
│    ▼                                                           │
│ engine/    TS puro: init, reduce, funciones derivadas.         │
│            No importa React, DOM, window ni textos.            │
│    │ (lo usa)                                                  │
│    ▼                                                           │
│ view/      React + CSS. Traduce ids a textos, dibuja,          │
│            convierte input en acciones.                        │
│    │                                                           │
│    ▼                                                           │
│ platform/  Adaptadores: bucle rAF, almacenamiento, visibilidad,│
│            semilla, locale del sitio, rutas del portafolio.    │
└────────────────────────────────────────────────────────────────┘
```

Reglas de dependencia (las verifica ESLint con `no-restricted-imports`, ver §15.5):

- `engine/` no importa nada de `view/`, `platform/`, `react`, ni APIs del navegador.
- `content/` solo importa tipos del motor y `core/types`.
- Nada fuera de `src/game/` importa de `src/game/`, salvo el módulo de ruta (import dinámico) y
  `src/game/entry.ts` (metadatos para el bloque de Home, sin código de juego).

### 4.2 Contrato del motor

Cada misión expone un motor con la misma forma: un reducer puro que devuelve el nuevo estado y los
eventos que produjo.

```ts
// core/types.ts
export type Locale = 'es' | 'en'
export type L10n = Readonly<Record<Locale, string>>
export type MissionId = 'firewall' | 'detection' | 'recovery'
export type Mode = 'realtime' | 'untimed'

export interface Step<S, E> {
  readonly state: S
  readonly events: readonly E[]
}

export interface Engine<S, A, E, C> {
  init(config: C, seed: number): S
  reduce(state: S, action: A): Step<S, E>
}
```

Propiedades exigidas:

- **Puro y determinista.** `reduce` no lee reloj, `Math.random` ni globals. El tiempo entra como
  acción (`{ type: 'tick', dt }` en M01; costo en minutos simulados en M03). El RNG vive en el
  estado como un `uint32`.
- **Inmutable.** Devuelve objetos nuevos. A esta escala (≤ 10 entidades por tick) el costo de
  asignar memoria es despreciable. Si el perfilado lo contradice (§14), se cambia dentro del motor
  sin tocar la interfaz.
- **Sin textos.** El motor emite ids y códigos (`payloadId`, `reason: 'breach'`). La vista los
  traduce. Cambiar de idioma no afecta el estado.
- **Invariantes en desarrollo.** `assertInvariants(state)` corre en tests y en `import.meta.env.DEV`
  (por ejemplo, integridad ≥ 0, sin paquetes resueltos en la lista de vuelo).

RNG (mulberry32, dominio público):

```ts
// core/rng.ts
export function rngNext(s: number): readonly [value: number, next: number] {
  const next = (s + 0x6d2b79f5) | 0
  let t = Math.imul(next ^ (next >>> 15), 1 | next)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}
```

Semilla: `?seed=` si existe y es válida; si no, `crypto.getRandomValues(new Uint32Array(1))[0]`. El
debrief muestra la semilla en el pie, en pequeño ("Partida 3F2A9C"), con un enlace para repetirla.

### 4.3 DOM y SVG, no Canvas

| Criterio | DOM + SVG | Canvas |
|---|---|---|
| Leer texto (la mecánica) | Tipografía del sitio, nitidez, zoom del navegador, selección | Texto rasterizado; zoom y nitidez a mano |
| Accesibilidad | Botones, tablas, formularios y live regions nativos | Hay que construir un árbol accesible paralelo |
| Tema claro/oscuro | Tokens CSS sin más | Leer tokens y redibujar |
| Rendimiento necesario | ≤ 10 elementos móviles con `transform`: compositor | Sobra |
| Tests | Testing Library y Playwright por rol y texto | Tests de píxeles o hooks especiales |

SVG se usa para lo que es dibujo: el rack de integridad (M01), los conectores del diagrama y la
serie temporal de errores (M03). Los nodos interactivos del diagrama son botones HTML, no `<g>`
clicables.

### 4.4 Bucle en tiempo real (solo M01)

```ts
// platform/loop.ts — paso fijo con acumulador
const STEP_MS = 1000 / 60
const MAX_STEPS_PER_FRAME = 3 // equivale a recortar dt a 50 ms

export function startLoop(store: FirewallStore): () => void {
  let last = performance.now()
  let acc = 0
  let id = requestAnimationFrame(function frame(now) {
    acc += Math.min(now - last, STEP_MS * MAX_STEPS_PER_FRAME)
    last = now
    while (acc >= STEP_MS) {
      store.dispatch({ type: 'tick', dt: STEP_MS })
      acc -= STEP_MS
    }
    store.writePositions() // escribe --x en cada paquete registrado
    if (store.getState().status === 'running') id = requestAnimationFrame(frame)
  })
  return () => cancelAnimationFrame(id)
}
```

- El bucle arranca solo con `status === 'running'` y se cancela al pausar, al terminar o al desmontar.
  Es idempotente bajo `StrictMode`: el efecto que lo arranca devuelve la función de limpieza.
- Pausa automática (acción `{ type: 'pause', reason }`): `document.visibilityState === 'hidden'`,
  tablero visible en menos del 50 % (hook `useInView` existente con `threshold: 0.5`) y `blur` de la
  ventana. **Reanudar requiere una acción explícita** del jugador ("Continuar", que recibe el foco).
- M02 y M03 no tienen bucle: cada interacción despacha una acción, el motor reduce y React renderiza.

### 4.5 Integración con React

- M02 y M03: hook `useEngine(engine, config, seed)` sobre `useReducer`, que guarda `state` y los
  `events` del último paso.
- M01: un store mínimo (`createStore`) con `subscribe`/`getState`. El estado tiene `rev`, un contador
  que solo cambia en cambios estructurales (aparece o se resuelve un paquete, cambia el puntaje, la
  oleada, la integridad o el estado). React se suscribe a `rev` con `useSyncExternalStore`; las
  posiciones las escribe `writePositions()` con `el.style.setProperty('--x', String(x))` sobre un
  `Map<packetId, HTMLElement>` que llenan los callbacks de ref de cada paquete.
- Los eventos de cada paso alimentan: el live region (con límite de frecuencia, §12.2), las clases
  de feedback visual y el resumen del debrief. **No se envían a analítica**: V1 no tiene tracking de
  eventos de juego.

### 4.6 Prerender e hidratación

Con el prerender confirmado (D4, ADR-0001, 2026-10-06), se prerenderizan el hub, los briefings y
la versión genérica del cierre (título, texto, metadatos). El progreso se lee de `localStorage` en un efecto, no durante el
render, y `getServerSnapshot` devuelve el progreso vacío: así no hay diferencias de hidratación. El
motor solo se inicializa al pulsar "Iniciar".

### 4.7 Errores

- Un `ErrorBoundary` por misión muestra "Algo falló en esta misión. Volver a Cyber Ops" sin romper
  el resto del sitio.
- Si falla la carga del módulo de una ruta del juego tras un deploy con hashes nuevos, React Router
  recarga una sola vez **la página actual**, no la de destino, y el jugador repite la navegación
  (11 §9, spike D4). Si falla un chunk diferido propio y la recarga no lo resuelve, el boundary de
  la ruta ofrece "Recargar la página".
- Las violaciones de invariantes lanzan error solo en desarrollo; en producción se registran con
  `console.error` y el juego sigue.

---

## 5. Tipos compartidos

```ts
// core/types.ts (continuación)
export type Tier = 1 | 2 | 3 // 1 evidente, 2 moderado, 3 sutil

export interface MissionProps {
  mode: Mode
  seed: number
  onFinish(result: MissionResult): void
  onExit(): void
}

export interface MissionResult {
  mission: MissionId
  mode: Mode            // M02 y M03 siempre 'untimed'
  score: number
  completed: boolean
  summary: MissionSummary
}

export type MissionSummary =
  | {
      mission: 'firewall'
      outcome: 'survived' | 'breached' | 'finished'
      threatsBlocked: number
      threatsTotal: number
      legitDelivered: number
      legitTotal: number
      falsePositives: number
      breaches: number
      waveReached: number // 0 en modo sin tiempo
    }
  | {
      mission: 'detection'
      cases: ReadonlyArray<{ caseId: DetectionCaseId; score: number; max: number }>
      keyEventFound: boolean
      rule?: RuleConfig
    }
  | {
      mission: 'recovery'
      outcome: 'recovered' | 'timeout'
      minutes: number
      failedRequests: number
      degradedRequests: number
      diagnosisCorrect: boolean
    }

// Enlaces de salida: ids de ruta del portafolio, no strings de URL.
export type PortfolioRouteId = string // tipo real lo exporta el registro de rutas de 02/04
export interface ExitLink {
  route: PortfolioRouteId
  hash?: string
  label: L10n
  note: L10n // "En el juego, simulado. Aquí, lo que construí."
}
```

---

## 6. Misión 01 · Firewall

> **Reescrita (2026-10-19, César).** Se juega dentro del juego, contra srv-01 real, desde la consola. El
> diseño de 2026-10-05 (tres carriles en tiempo real, paquetes que cruzan la pantalla, inspector) queda
> como antecedente: la tesis y las reglas de honestidad se conservan, la forma cambia. Ya no es un
> minijuego arcade; es defender tu propio servidor con las herramientas reales.

### 6.1 Objetivo y tesis

- Narrativa: es de noche (23:47 del turno). Una oleada de peticiones HTTP está golpeando a srv-01 a
  través de nginx. Mezcla clientes legítimos con intentos de inyección desde internet. Tú eres quien
  opera el servidor.
- Concepto: HTTP → petición → payload → filtrado en el borde, y la corrección en el código.
- Tesis (debrief): **el filtro en el borde compra tiempo; la corrección vive en el código.** Bloquear
  de más también rompe el servicio (el falso positivo cuesta). Técnicamente, filtrar aquí es más de WAF
  que de firewall de red; el nombre se mantiene porque se entiende, y el debrief lo aclara.
- Lo que demuestra (§1.3): clases de inyección (SQLi, XSS, path traversal, command injection, SSTI,
  SSRF, NoSQLi, prototype pollution, JWT `alg: none`, Log4Shell), variantes codificadas, el costo del
  falso positivo y «la corrección vive en el código».

### 6.2 Escenario montado en la simulación

Al pulsar «Empezar», el adaptador monta la oleada sobre srv-01, de forma determinista (semilla del hub):

- Una tanda de peticiones a nginx (puerto 80) desde IPs de documentación (RFC 5737: `198.51.100.0/24`,
  `203.0.113.0/24`, `192.0.2.0/24`), mezcla de:
  - **Clientes legítimos** desde unas pocas IPs estables (p. ej. `203.0.113.10`, `.11`), con rutas
    sanas (`GET /api/rooms`, `POST /api/reservations` con cuerpo válido, `GET /api/health`), incluidas
    las «legítimas engañosas» del catálogo (`GET /api/rooms?q=O'Higgins`, un apóstrofo en un dato).
  - **Intentos de inyección** desde otras IPs (p. ej. `198.51.100.66`, `.67`, `203.0.113.200`…), de las
    clases del catálogo y con variantes codificadas (`..%2f..%2f`, JWT `eyJhbGciOiJub25lIn0…`).
- La oleada queda en `/var/log/nginx/access.log` (el jugador la lee con `tail -f`/`grep`), con la IP de
  origen real de cada petición. Contra la API vulnerable en producción (`v1.4.2`), un `POST`
  malformado/injección hace lo que ya hace la simulación: `500` y el proceso se cae (lección: validar la
  entrada). Ese es el gancho para desplegar la corrección.
- Opcional (realismo, si el motor lo soporta al integrar, §sim-requests): una **segunda oleada de
  confirmación** a pedido («probar el filtro»): repite los orígenes; los que el jugador bloqueó salen
  como `[UFW BLOCK]` y los que no, vuelven a pasar.

El montaje requiere que la petición HTTP de la simulación acepte una IP de origen externa (`clientIp`),
para que el access.log muestre la IP que hay que bloquear. Mientras no exista, la ventana lista los
orígenes de la oleada para que el jugador los pueda bloquear igual (§sim-requests lo detalla).

### 6.3 Qué hace el jugador (consola)

1. **Leer la oleada**: `ssh ops@10.0.9.10`, luego `tail -f /var/log/nginx/access.log`,
   `grep -E "DROP|UNION|<script|\.\./|jndi:|\\\$\\{" /var/log/nginx/access.log`,
   `cat /var/log/nginx/access.log | awk '{print $1}' | sort | uniq -c | sort -rn` para ver qué IP
   manda más. Pivotar por IP, método y ruta con las herramientas de texto.
2. **Filtrar en el borde** con `ufw`: `sudo ufw deny from 198.51.100.66`, `sudo ufw deny from
   203.0.113.0/24`, etc. Bloquear los orígenes maliciosos **sin** tocar los legítimos (un
   `ufw deny from 203.0.113.10` sería un falso positivo: tumba a un cliente real).
3. **Desplegar la corrección** (la de verdad): desde el PC, `scp ~/builds/reservas-api-v1.4.3.tar.gz
   ops@10.0.9.10:/srv/releases/`, y en srv-01 `sudo ops-deploy v1.4.3`. La `v1.4.3` valida la entrada:
   la misma inyección ahora responde `400`, no tumba el proceso. El filtro del borde compró tiempo; el
   arreglo está en el código.

### 6.4 Objetivos y comprobación (desde la simulación)

Se comprueban EFECTOS, no comandos tecleados. La comprobación es pura (`missions/engines/firewall.ts`,
lee `snapshot.sim`):

| Objetivo | Obligatorio | Se cumple cuando | Se lee de |
|---|---|---|---|
| Identificaste y bloqueaste la oleada en el borde | Sí | `ufw` niega todos (o casi) los orígenes maliciosos de la oleada | `sim.ufw.rules` + `ufwVerdict` sobre los orígenes del escenario |
| No bloqueaste tráfico legítimo | Sí | ninguna regla de `ufw` niega un origen legítimo del escenario | `sim.ufw.rules` + `ufwVerdict` |
| Desplegaste la corrección en el código | Sí | la versión viva valida la entrada (`v1.4.3`+) y la API responde | `sim.release` (releaseOf().validates) + unidad `api` running |
| El servicio quedó en pie | Sí | nginx + api + db sirviendo, health check 200 | `probe(sim) === 'ok'` |
| (Opcional) Pasaste el filtro de confirmación sin fugas ni falsos positivos | No | en la segunda oleada, 0 maliciosas pasan y 0 legítimas se bloquean | engine, con `ufwVerdict` sobre la oleada |

La precisión del filtro (maliciosas bloqueadas / total, legítimas que pasan / total, falsos positivos)
se calcula en el motor con `ufwVerdict` sobre el escenario sembrado: es determinista y testeable sin
DOM, y no depende de que la segunda oleada llegue a despacharse.

### 6.5 Puntaje (dentro de la recompensa del catálogo)

Recompensa de la misión en `missions.ts`: **100 puntos** (provisional). Reparto:

| Componente | Puntos |
|---|---|
| Bloqueo en el borde (proporción de maliciosas que tu `ufw` detiene) | hasta 40 |
| Sin falsos positivos (resta por cada origen legítimo bloqueado) | hasta 20 |
| Corrección desplegada y servicio sano | 40 |
| Pista abierta | −5 cada una (mínimo 0) |

Completar = los cuatro objetivos obligatorios en verde. Los puntos se redondean y nunca bajan de 0; el
total que suma al hub es, como mucho, la recompensa del catálogo.

### 6.6 Debrief

- **Qué pasó**: agrupa las clases de inyección que llegaron, cuáles bloqueaste y cuáles no, con un
  ejemplo (la subcadena peligrosa marcada) y cómo se previene cada una en el código (consultas
  parametrizadas, escape de salida, listas de valores permitidos, validación de esquema).
- **Legítimas que parecían amenazas**: el apóstrofo en un apellido, un `<` en un dato. Bloquearlas es el
  falso positivo que también rompe el servicio.
- **La idea**: «Un filtro en el borde compra tiempo. La corrección vive en el código.» / «A filter at
  the edge buys time. The fix lives in the code.»
- **Transición → 02**: «El firewall filtra lo que entra por HTTP. No todo entra por ahí.» / «The
  firewall filters what comes in over HTTP. Not everything does.»
- **Lo real** (opcional): cómo valido la entrada en mis proyectos (caso de estudio, sección de
  seguridad).

### 6.7 Modo sin límite de tiempo y accesibilidad

La mecánica ya no es en tiempo real: no hay paquetes que cruzan la pantalla ni reflejos. Toda la misión
es lectura de logs y comandos, sin reloj (ADR 0012: el equivalente sin tiempo es el modo por defecto, y
aquí es el único). Por tanto:

- Se juega entera con teclado (las consolas ya lo son) y con lector de pantalla (logs y objetivos son
  texto; las celdas de log llevan `translate="no"`).
- Los objetivos se anuncian al cumplirse en un `role="status"` con límite de frecuencia.
- Sin movimiento esencial; «reducir movimiento» quita los fundidos. Nada depende solo del color.
- La oleada no presiona por tiempo: el jugador bloquea y despliega a su ritmo; la segunda oleada de
  confirmación es a pedido.

### 6.8 Definition of Done (Misión 01)

- [ ] Motor puro de la misión (montaje determinista, objetivos leídos de la simulación, puntaje) con
      tests sin DOM y deterministas con semilla.
- [ ] Jugable de punta a punta solo desde la consola: leer el access.log, bloquear con `ufw`, desplegar
      `v1.4.3`, servicio en pie.
- [ ] La comprobación lee EFECTOS (reglas de `ufw`, `sim.release`, health), no comandos tecleados.
- [ ] Falsos positivos penalizados; precisión calculada con `ufwVerdict` sobre el escenario sembrado.
- [ ] Debrief con clases de inyección vistas, legítimas engañosas, tesis, transición y salida opcional.
- [ ] Objetivos anunciados en `role="status"`; sin movimiento esencial; recorrido con lector de pantalla.
- [ ] César revisó los textos en ES y EN.

---

## 7. Misión 02 · Detección

> **Reescrita (2026-10-19, César).** Se juega dentro del juego, sobre los logs reales de srv-01, desde la
> consola. El diseño de 2026-10-05 (tres casos en páginas propias, con eventos de Windows 4624/4625 y un
> tuner de reglas de Wazuh) se adapta al laboratorio del juego: la fuente ahora es el `auth.log` de
> srv-01 (sshd), no Windows, y la respuesta se da con las herramientas reales del servidor. Se conservan
> la tesis, la distinción evento/alerta/incidente y las reglas de honestidad (§7.1 y §1.4 siguen
> vigentes: datos simulados, nada atribuido al Wazuh SOC Lab que no hizo, ningún texto dice que hay un
> SIEM real). El tuner de reglas se mantiene como ejercicio simulado y etiquetado.

### 7.1 Objetivo y tesis

- Narrativa: esa misma noche, alguien prueba suerte contra srv-01 por SSH. No entra por HTTP: hay que
  encontrarlo en los logs del propio servidor.
- Concepto: logs → pivotar por campos → IOC → separar ruido de ataque → respuesta proporcional.
- Tesis: **una alerta no es un incidente, y un incidente puede no tener alerta.** Y ninguna regla lo
  detecta todo: diseñarla es elegir qué falla aceptas.
- Honestidad: los registros son simulados; del Wazuh SOC Lab se toma el método de investigación, no sus
  datos (texto puente de 08 §8, sin reescribir). El `auth.log` del juego es `sshd`, no Windows; el tuner
  es un ejercicio simulado, no un SIEM.

### 7.2 Escenario montado en la simulación

La misión monta una intrusión por SSH contra srv-01 (reutiliza el motor de amenazas de la simulación,
`server/sim/attacks.ts`, con semilla del hub). Según la defensa del servidor:

- Con **login por contraseña** (perfil sin llaves) y sin defensa, la fuerza bruta avanza en el
  `auth.log`: enumeración de usuarios (`Invalid user …`, `Failed password for invalid user …`),
  adivinación contra `ops`, y —si no se corta— un `Accepted password for ops …` que CONFIRMA el
  compromiso, seguido de persistencia (usuario nuevo en el sistema) y un minero (CPU al techo). Ese
  éxito tras los fallos es el **evento clave**.
- El origen es una IP de documentación (RFC 5737). Hay ruido legítimo alrededor (sesiones de `ops`
  correctas, un `sudo` del propio jugador) para que pivotar importe.
- La misión necesita disparar esa intrusión al empezar (hoy los ataques llegan al azar). Es la acción de
  montaje que se pide al integrador (§sim-requests). Mientras no exista, la ventana trae el `auth.log`
  del escenario como conjunto simulado y el jugador lo analiza con las mismas herramientas; al integrar
  la acción, el análisis pasa a leer el journal vivo (`/var/log/auth.log`).

### 7.3 Qué hace el jugador (consola) y la distinción evento/alerta/incidente

1. **Triage**: la ventana presenta la «alerta» simulada (muchos fallos de login desde un mismo origen).
   Una alerta no es un incidente: hay que investigar.
2. **Pivotar** en el `auth.log` con las herramientas de texto:
   - `grep 'Failed password' /var/log/auth.log | tail -n 20`
   - `grep -c 'Failed password' /var/log/auth.log` (cuántos)
   - `cat /var/log/auth.log | grep sshd | awk '{print $NF}' | sort | uniq -c` (agrupar; «pivotar por
     campo» es la habilidad)
   - `grep 'Accepted password' /var/log/auth.log` (¿hubo éxito? el evento clave)
3. **Clasificar y dar severidad** en la ventana (evento esperado / alerta sin explicar / incidente;
   baja / media / alta / crítica), con las definiciones del laboratorio como ayuda. El nivel de la regla
   es una señal inicial, no la severidad.
4. **Responder de forma proporcional**, con la consola donde se puede:
   - Cortar el origen: `sudo ufw deny from <ip>` y `sudo ufw limit 22/tcp` (frena la fuerza bruta).
   - Endurecer el acceso: login solo por llaves (el perfil del servidor), desplegar nada en la API.
   - Si fue un falso positivo (p. ej. un script de respaldo que erró la clave un par de veces), la
     respuesta correcta es **no actuar** y documentar: aislar o reiniciar el servidor por eso sería
     dañino.
   - Acciones que no tienen comando propio (deshabilitar una cuenta, preservar evidencia) se eligen en
     la ventana como decisión de analista, claramente simuladas.

### 7.4 Los tres momentos (adaptados)

| Momento | Qué enseña | Fuente |
|---|---|---|
| Falso positivo | Una alerta por ruido benigno (reintentos de una cuenta de servicio): clasificar «esperada», severidad baja, respuesta «documentar y cerrar». No sobrerreaccionar | `auth.log` simulado con reintentos benignos |
| El incidente | Fuerza bruta → éxito → persistencia. IOCs (la IP, la cuenta, el usuario nuevo), evento clave (`Accepted password` tras los fallos), clasificación «incidente», severidad crítica, respuesta: cortar el origen (`ufw`), contener, preservar | `auth.log` de la intrusión (sshd) |
| Ajusta la regla | Detection engineering: falsos positivos vs falsos negativos; una sola regla no cubre fuerza bruta rápida, password spraying y ataque lento a la vez | Tuner simulado (dataset fijo, §7.6 del diseño anterior), en la ventana, etiquetado |

El tuner de reglas se conserva del diseño anterior (pseudorregla en lenguaje natural, `N` fallos en `T`
minutos, agrupar por origen o cuenta, ignorar red interna; evaluación pura sobre un dataset fijo con las
cinco invariantes de §7.6). No se presenta como un SIEM ni como reglas reales de Wazuh.

### 7.5 Objetivos y comprobación

| Objetivo | Obligatorio | Se cumple cuando | Se lee de |
|---|---|---|---|
| Encontraste el evento clave | Sí | el jugador marca el `Accepted password` tras los fallos (o el `no hay éxito` si no lo hubo) | decisión en la ventana, cotejada con el escenario |
| Clasificaste y diste severidad correctas | Sí | coinciden con la rúbrica | ventana |
| Respuesta proporcional | Sí | cortaste el origen con `ufw` (incidente) o no actuaste (falso positivo), sin acciones dañinas | `sim.ufw` para el corte real; ventana para el resto |
| (Opcional) Guardaste una regla con buen equilibrio | No | la regla guardada detecta ≥ 2 ataques sin fatiga alta | tuner (puro) |

El corte del origen se verifica de verdad en `sim.ufw` (es una operación de consola real). La
clasificación, el evento clave y el tuner se evalúan contra el contenido (puro, testeable).

### 7.6 Puntaje, debrief y accesibilidad

- Recompensa del catálogo: **150 puntos**. Reparto: evento clave 40, clasificación + severidad 40,
  respuesta proporcional 50 (resta por cada acción dañina), tuner 20 (opcional). Pistas −5. Mínimo 0.
- **Debrief — qué pasó**: el patrón (enumeración → adivinación → éxito → persistencia → evasión), y
  «después del compromiso el silencio también es una señal». Mapeo a MITRE ATT&CK como «Más información»
  (verificado al escribir el contenido).
- **La idea**: «Una alerta dispara la investigación; el incidente lo decides tú. Y una sola regla
  siempre deja algo fuera.»
- **Transición → 03**: «No todos los incidentes tienen un atacante. A veces basta un cambio razonable.»
  / «Not every incident has an attacker. Sometimes a reasonable change is enough.»
- **Lo real** (opcional): el Wazuh SOC Lab (pipeline de detección, validación FIM, metodología y el
  roadmap: fuerza bruta y ajuste de detecciones como pendientes), con el texto puente de 08.
- Accesibilidad: todo texto y controles nativos; sin reloj; filtrar/agrupar se hace en la consola;
  clasificar/responder con `fieldset`/radios/casillas; anuncios en `role="status"`; `translate="no"` en
  logs. Sin límite de tiempo por diseño (WCAG 2.2.1).

### 7.7 Definition of Done (Misión 02)

- [ ] Montaje de la intrusión por SSH (o dataset simulado equivalente mientras no exista la acción de
      montaje), investigable desde la consola con `grep`/`awk`/`sort`/`uniq`.
- [ ] Motor puro: evento clave, clasificación, severidad, respuesta y tuner con tests; golden de las 48
      configuraciones del tuner con sus invariantes.
- [ ] El corte del origen se comprueba en `sim.ufw`; el resto, contra el contenido.
- [ ] Texto puente visible y coherente con 08; nada atribuido al laboratorio que no hizo; «SIEM»/«Wazuh»
      solo en los textos aprobados.
- [ ] Todas las IPs en rangos reservados (test); recorrido con lector de pantalla.
- [ ] César revisó los textos en ES y EN.

---

## 8. Misión 03 · Recuperación

> **Reescrita (2026-10-19, César).** Se juega dentro del juego, contra srv-01 real, desde la consola. El
> escenario de 2026-10-05 (claves de caché que nunca se reutilizan → cascada caché/base de datos, con un
> modelo paramétrico propio) se adapta a lo que la simulación de srv-01 modela de verdad: un despliegue
> razonable (`v1.4.4-hotfix`) introduce una fuga de memoria; bajo tráfico normal el proceso crece hasta
> que el cgroup lo mata (OOM) y, si hay auto-reinicio puesto por reflejo, entra en bucle hasta que
> systemd se rinde (`start-limit-hit`). Se conserva la tesis (la complejidad crea modos de falla, sin
> atacante), el síntoma-vs-causa, mitigar antes de diagnosticar, las acciones contraproducentes con
> consecuencias y el postmortem sin culpables. El modelo paramétrico de §8.3 queda como antecedente.

### 8.1 Objetivo y tesis

- Narrativa: al día siguiente. Hace unos minutos se desplegó un hotfix «urgente» (`v1.4.4-hotfix`,
  «búsqueda de habitaciones más rápida», sin probar bajo carga). La API empieza a caerse sola. No hay
  atacante.
- Concepto: síntoma (la API muere y vuelve 502) vs causa (el hotfix tiene una fuga de memoria);
  correlacionar con el cambio (el deploy); mitigar primero (rollback); el auto-reinicio es una tirita.
- Tesis (cierra el postmortem, sin culpables): «Los sistemas no fallan porque a sus ingenieros no les
  importe. Fallan porque la complejidad crea modos de falla.» / «Systems don't fail because engineers
  don't care. They fail because complexity creates failure modes.»

### 8.2 Escenario montado en la simulación

Al empezar, el adaptador deja srv-01 con `v1.4.4-hotfix` como versión viva (el «despliegue razonable de
hace cinco minutos») y la fuga activa. La simulación ya modela esto: con el hotfix corriendo, la memoria
sube (`IDLE_LEAK_MB_PER_S`, y más con cada petición) hasta `MemoryMax`, y el cgroup mata el proceso
(`oom-kill`, journal `kernel: Memory cgroup out of memory: Killed process …`). El síntoma que ve el
jugador: `GET /api/health` da `502 Bad Gateway` a ratos, `systemctl status reservas-api` muestra `failed
(Result: oom-kill)` o reinicios, y el journal registra la caída.

Montarlo requiere poner esa versión como viva sin esperar los ~15 s de un `ops-deploy` real. Es la
acción de montaje que se pide al integrador (§sim-requests). Mientras no exista, el briefing pide al
jugador que haga él el despliegue del hotfix (`scp` + `ops-deploy v1.4.4-hotfix`), y la misión arranca
desde ahí; el resto (diagnóstico y recuperación) es idéntico.

### 8.3 Qué hace el jugador (consola)

1. **Ver el síntoma**: `systemctl status reservas-api`, `journalctl -u reservas-api -n 50`,
   `curl http://localhost/api/health`. Ve `oom-kill` / `502` y que la memoria crecía.
2. **Correlacionar con el cambio**: `systemctl cat reservas-api`, `ls /srv/releases/`, el journal de
   `ops-deploy`: la caída empezó justo tras el hotfix. Síntoma vs causa.
3. **Mitigar primero (rollback)**: desplegar la versión anterior sana con `sudo ops-deploy v1.4.3` (o
   `v1.4.2`). El health check vuelve a 200 y la fuga desaparece. La corrección de verdad es volver atrás,
   no reiniciar.
4. **Evitar los reflejos**: `systemctl restart reservas-api` la revive un momento y vuelve a morir (no
   cambia la causa); poner `Restart=always` sin arreglar la causa la mete en bucle hasta
   `start-limit-hit` («Start request repeated too quickly»). La misión lo detecta y lo cuenta en el
   postmortem.

### 8.4 Objetivos, acciones contraproducentes y comprobación

| Objetivo | Obligatorio | Se cumple cuando | Se lee de |
|---|---|---|---|
| Identificaste la causa (el hotfix con fuga), no solo el síntoma | Sí | el jugador elige la causa correcta en la ventana | selector de causa raíz (ventana) |
| Mitigaste con rollback | Sí | la versión viva es una sana anterior (`v1.4.3`/`v1.4.2`) y la API responde | `sim.release` + `sim.previous` + unidad `api` running |
| El servicio quedó sano y estable | Sí | health 200 y sin OOM en la ventana reciente | `probe(sim)` + journal reciente |
| Postmortem sin culpables completado | Sí | el jugador elige hasta 3 acciones de seguimiento | ventana |

Acciones contraproducentes, con consecuencia (restan en «lo que empeoró» del postmortem, no bloquean):

- `systemctl restart reservas-api` por reflejo (vuelve a caer): «reiniciar no cambió la causa».
- `Restart=always`/`on-failure` sin rollback (bucle → `start-limit-hit`): «el auto-reinicio es una
  tirita; la unidad terminó rindiéndose».
- Escalar/afinar la capa equivocada (no hay comando que ayude aquí): el runbook de la ventana avisa.

La comprobación lee EFECTOS: `sim.release`/`sim.previous` para el rollback, `probe(sim)` para la salud,
y el journal reciente (`queryJournal`) para detectar los reinicios por reflejo y el bucle.

### 8.5 Puntaje y postmortem (sin culpables)

- Recompensa del catálogo: **150 puntos**. Reparto: causa correcta 40, rollback aplicado 40, servicio
  sano y estable 40, postmortem completado 30; resta por cada acción contraproducente (hasta −30);
  pistas −5. Mínimo 0.
- **Postmortem** (en la ventana, dentro del juego): resumen, impacto simulado (minutos con 502s,
  peticiones afectadas, de `sim`), línea de tiempo de TUS acciones (del registro de la misión), causa
  raíz, «lo que ayudó» (el rollback) y «lo que empeoró» (los reflejos), y hasta 3 acciones de
  seguimiento (deploys graduales con rollback por SLO, alerta de memoria/health, test de carga del
  hotfix, etc.). «Revisar quién aprobó el deploy» recibe la explicación de por qué un postmortem sin
  culpables no busca culpables. Las acciones de seguimiento no puntúan.
- **La idea / cierre**: la frase de la tesis cierra el postmortem.
- **Transición**: es la última de las tres con contenido; el debrief enlaza el cierre del juego (el
  marcador y la tesis general) y, opcional, «Lo real».
- **Lo real** (opcional): los modos de falla del caso Quantum (fail closed del PDP, fail open del
  chequeo de sesión, eventos perdidos sin outbox) y los ensayos de criterio de ingeniería.

### 8.6 Accesibilidad y Definition of Done (Misión 03)

- Sin reloj real: el tiempo es el de la simulación; «minutos» siempre con «simulados» la primera vez.
  Cada acción de consola ya anuncia su resultado; los objetivos y el postmortem son texto y controles
  nativos; el estado de cada unidad es texto, no solo color.

- [ ] Montaje del hotfix con fuga (o despliegue por el jugador mientras no exista la acción de montaje).
- [ ] Motor puro: causa, rollback, estabilidad, acciones contraproducentes y postmortem con tests;
      golden de los caminos (no hacer nada → sigue cayendo; rollback → sano; reinicio por reflejo →
      vuelve a caer; `Restart=always` sin rollback → bucle).
- [ ] La comprobación lee EFECTOS (`sim.release`, `probe`, journal), no comandos tecleados.
- [ ] Postmortem generado desde el registro real de acciones; reglas de «ayudó/empeoró» con tests.
- [ ] Métricas etiquetadas como simuladas; las frases de cierre aparecen en ES y EN.
- [ ] César revisó los textos en ES y EN.

---

## 9. Persistencia

**Solo `localStorage`.** Justificación: V1 no tiene backend (00). Lo único que vale la pena
recordar es qué misiones se jugaron, los mejores puntajes y el modo preferido. No hay datos
personales ni identificadores: es almacenamiento funcional en el dispositivo, sin tracking. Un
leaderboard requeriría backend, moderación y anti-trampas: fuera de V1 (14).

```ts
// core/progress.ts
export const PROGRESS_KEY = 'cyber-ops:progress:v1'

export interface ProgressV1 {
  v: 1
  missions: Record<MissionId, {
    played: boolean
    completed: boolean
    best: Partial<Record<Mode, number>>
  }>
  endingSeen: boolean
  preferredMode?: Mode
}

export function recordResult(p: ProgressV1, r: MissionResult): ProgressV1 // pura
export function isProgressV1(x: unknown): x is ProgressV1                 // guard manual, sin Zod
```

- Se lee una vez al montar el hub o una misión (en un efecto). Se escribe al terminar una misión,
  al cambiar el modo preferido y al mostrar el cierre.
- Si el JSON es inválido o de otra versión, se usan valores por defecto y se sobrescribe en la
  siguiente escritura. Son solo puntajes: no se migran.
- Todo acceso va en `try/catch`. Si `localStorage` no está disponible (modo privado estricto,
  almacenamiento bloqueado), el adaptador usa memoria y el juego funciona igual.
- No se guarda una partida a medias: las misiones son cortas.
- Sin sincronización entre pestañas (evento `storage`): no aporta en V1.
- "Borrar progreso" elimina solo `PROGRESS_KEY`.

---

## 10. Relación con el portafolio

> **Reescrita (2026-10-19, César).** Cyber Ops es el escenario principal del portafolio (D11): «Seguridad»
> del header lleva al juego y el Wazuh SOC Lab queda como secundario. Las misiones ya no tienen página
> propia (§3.1), así que no hay enlaces de entrada ni de salida a páginas de misión: todo ocurre dentro
> del juego, y «Lo real» son salidas opcionales del juego al resto del sitio.

### 10.1 Entradas

| Desde | Forma | Destino |
|---|---|---|
| Header, «Seguridad» | Entrada principal (D11): el juego es el escenario de seguridad | `cyberOps.hub` |
| Home | Bloque bajo el trabajo principal: «Cyber Ops: endurece y opera tu propio servidor» con «Jugar» | `cyberOps.hub` |
| Security Lab (secundario) | Al final de la investigación: «Practica este razonamiento con datos simulados» | `cyberOps.hub` (ya no a una misión) |
| Casos de estudio | Enlace contextual: «Juega un incidente parecido (simulado)» | `cyberOps.hub` |
| Arquitectura / ADRs | «Cómo está hecho Cyber Ops» (ADR del motor) | — (salida inversa) |

Todas las entradas apuntan al hub; desde ahí se elige la misión dentro del juego. El enlace de Home
precarga el chunk del juego al pasar el cursor o enfocar (`prefetch="intent"`).

### 10.2 Salidas («Lo real», opcionales, dentro del debrief)

Las salidas ya no son el final obligatorio de una página de misión: son enlaces opcionales en el debrief
de cada misión, presentados como «salir del juego a lo real». El jugador puede ignorarlas y seguir
jugando. Siguen siendo `ExitLink` con ids de ruta (no URLs), y un test comprueba que cada id existe en el
registro de rutas; un candidato sin confirmar no se publica.

| Misión | Salida opcional | Nota visible |
|---|---|---|
| 01 Firewall | Sección de seguridad de un caso donde valido la entrada en el código (a confirmar por 07) | «En el juego filtraste en el borde. Aquí, cómo valido la entrada en el código.» |
| 02 Detección | Security Lab: pipeline de detección, validación FIM, metodología y el roadmap (fuerza bruta y ajuste de detecciones pendientes) | «En el juego, todo fue simulado. Aquí está lo que construí y validé, y lo que todavía no.» |
| 03 Recuperación | Modos de falla del caso Quantum y ensayos de criterio de ingeniería | «En el juego, la falla fue simulada. Aquí, cómo diseño para que falle mejor.» |

No hay salida de «cierre» aparte (ya no existe la página de cierre, §3.5): el cierre es el debrief de la
última misión y el marcador del hub, en la sala. Implementación: `missions/links.ts` declara las salidas
como `ExitLink` con ids de ruta; el integrador las resuelve con el `href` del sitio al montar el hub.

---

## 11. Contenido e i18n

- Todo texto del juego es `L10n` (`{ es, en }`), definido junto al dato que describe. El tipo exige
  ambos idiomas: un texto sin traducir no compila.
- Textos de la interfaz del juego (botones, etiquetas, instrucciones) en `i18n/strings.ts`, también
  como `L10n`, agrupados por pantalla.
- Lo que es código o log (payloads, líneas de log, claves de caché, IDs de eventos) es un string
  único, no se traduce ni se duplica (regla de 00).
- El único punto de contacto con el i18n del sitio es `useLocale()` (lo expone 05). Si 05 usa
  diccionarios por idioma para el resto del sitio, el juego conserva `L10n` en línea: su contenido
  es narrativo y se traduce por bloque, y la completitud la garantiza el tipo.
- Código en línea dentro de textos con backticks, renderizado con el mismo renderer de 05.
- Primero se escribe en español; el inglés dice lo mismo, con redacción natural.
- Las fechas y horas de los logs se muestran tal cual (UTC); los números de la interfaz, con
  `Intl.NumberFormat(locale)`.
- Tono: primera persona solo en los textos puente y de salida (es César hablando de su trabajo); el
  resto en segunda persona, directa. Sin "hackers", "élite" ni "ciberataque masivo". Sentence case.
  Sin emojis.

Estructura de un archivo de contenido (ejemplo):

```ts
// missions/detection/content/case-fim.ts
export const caseFim = {
  id: 'fim-window',
  title: { es: 'Cambio de integridad', en: 'Integrity change' },
  alert: { ruleId: 'SIM-FIM-01', level: 7, host: 'ws-lab-01', t: '10:02:11Z',
           description: 'Integrity checksum changed' },
  context: [{
    es: 'Registro de cambios CHG-0142: prueba de FIM autorizada en `ws-lab-01`, de 10:00 a 10:15 UTC.',
    en: 'Change log CHG-0142: authorized FIM test on `ws-lab-01`, 10:00 to 10:15 UTC.',
  }],
  // timeline, entities, steps, rubric, hints, explanations, debrief…
} as const satisfies InvestigationCase
```

---

## 12. Accesibilidad (transversal)

### 12.1 Piso

Todo lo de 03 aplica (contraste AA en ambos temas, foco visible con `--accent`, objetivos ≥ 44 px).
Además:

| Requisito | Cómo se cumple |
|---|---|
| Teclado completo | Las tres misiones se terminan sin ratón (§6.13, §7.12, §8.10) |
| 2.1.4 Atajos de una tecla | Solo activos con el foco en el tablero de M01 |
| 2.2.1 Tiempo ajustable | M01 con modo sin límite de tiempo elegible antes de empezar; M02 y M03 sin reloj |
| 2.2.2 Pausar | M01 se pausa con botón, `P`/`Escape` y automáticamente |
| 2.3.1 Destellos | Ningún efecto de parpadeo |
| 1.4.1 Uso del color | Estados con icono + texto; rack con rayado; ninguna información solo por color |
| 1.4.10 Reflow | M02, M03 y el modo sin límite de M01 funcionan a 320 px. El modo en tiempo real a 320 px usa 2 carriles; su equivalente que reflowea es el modo sin límite |
| 4.1.3 Mensajes de estado | `role="status"` / `aria-live="polite"`, con límite de frecuencia |
| Idioma de partes | `translate="no"` en código y logs; los textos siguen el `lang` de la página |

### 12.2 Estrategia de lector de pantalla

- Cada misión tiene un `<h1>` y el foco va al encabezado al cambiar de fase (briefing → partida →
  debrief).
- Un solo live region por misión (`LiveRegion`), con cola, coalescencia de mensajes y un máximo de
  un anuncio cada 2 s en M01.
- M01 en tiempo real no se narra paquete a paquete (sería inutilizable); el equivalente es el modo
  sin límite, ofrecido de forma explícita y sin estigma ("mismo contenido").
- M02 y M03 son documentos y formularios: el lector de pantalla los recorre con su navegación normal.

### 12.3 Movimiento

- `prefers-reduced-motion: reduce` (con el hook `useMediaQuery` existente): preselecciona el modo
  sin límite; quita fades, transiciones y el crecimiento de la barra de oleada; las resoluciones
  son instantáneas.
- Fuera de M01, el único movimiento es un fade de ≤ 150 ms al cambiar de estado, que desaparece con
  reduced motion.

---

## 13. Responsive y táctil

| Contexto | M01 tiempo real | M02 | M03 |
|---|---|---|---|
| Contenedor ≥ 900 px | 3 carriles, chips con `--step-0` | Tres zonas: alerta y contexto, timeline, paso | Diagrama horizontal, inspección y acciones en dos columnas |
| 560–899 px | 3 carriles, chips con `--step--1` | Alerta y contexto arriba, timeline, paso | Diagrama horizontal compacto, columnas apiladas |
| < 560 px | 2 carriles, chips de hasta 2 líneas (`max-width: 88 %`), `spawnMs × 1.5`, inspector con botón ancho | Todo apilado; timeline como lista de filas | Diagrama vertical; acciones como lista |

- Los cortes se hacen con container queries sobre el contenedor de la misión, no con media queries
  del viewport.
- Táctil en M01: se bloquea en `pointerdown` (primario, botón 0) sobre el chip, porque con un objetivo
  en movimiento `click` puede caer en el carril y perderse. El tablero usa `touch-action:
  manipulation` (no `none`: la página debe poder desplazarse). Si el tablero queda a menos del 50 %
  visible, la partida se pausa.
- Altura del tablero ≤ 60 vh para que HUD, tablero e inspector quepan sin desplazar en un móvil
  de 640 px de alto.
- Chips con altura mínima de 44 px. Nada depende de hover.

---

## 14. Rendimiento

| Presupuesto | Valor | Cómo se verifica |
|---|---|---|
| JS del juego en el bundle de Home | **0 bytes** | Análisis del build (11) + regla de imports (§4.1) |
| Chunk del hub (shell + core) | ≤ 8 KB gzip | Script de tamaños en CI (11) |
| Cada misión (motor + vista + contenido) | ≤ 15 KB gzip | Ídem |
| Total del juego | ≤ 45 KB gzip JS + ≤ 6 KB gzip CSS | Ídem |
| Dependencias nuevas de runtime | **Ninguna** (sin Zod, sin librería de animación, sin store, sin Canvas) | Revisión de `package.json` |
| M01, trabajo por frame (oleada 6, CPU 4× ralentizada en Chrome) | ≤ 4 ms de script, sin layout forzado | Perfil de Performance en el DoD de M01 |
| M01, renders de React | Solo en cambios estructurales (≤ ~3 por segundo en la oleada 6) | React Profiler |
| M02/M03, INP | ≤ 200 ms en cada acción | Perfil y Lighthouse (11) |
| Memoria | Sin crecimiento tras 3 partidas seguidas | Heap snapshot |

- Cada misión es una ruta lazy. El core compartido queda en el chunk del hub.
- `will-change: transform` solo en paquetes en vuelo durante la partida.
- Fragment Mono ya la carga el sitio; el juego no agrega fuentes.
- `authDataset` se genera al entrar al caso 3 (es pequeño y determinista), no se incluye como JSON.

---

## 15. Testing

### 15.1 Motor (Vitest, sin DOM)

M01:
- RNG: misma semilla, misma secuencia (snapshot de los primeros 5 valores).
- Paso fijo: dos ejecuciones con la misma semilla producen la misma lista de `spawned`.
- Propiedades sobre 200 semillas, partida completa sin acciones: nunca hay solapamiento en un carril;
  proporción de amenazas por oleada dentro de ±0.10 de la tabla; ninguna amenaza de tier 3 antes de
  la oleada 5 ni legítimos engañosos antes de la 3;
  la integridad nunca es negativa; termina en `breached` o `survived`.
- Puntaje: bloqueo correcto, falso positivo, brecha y entrega, con valores exactos por oleada y tier.
- `blockLane` elige el de mayor `x`; con `paused` se ignoran `tick` y `block`.
- 2 carriles: el intervalo de aparición se escala ×1.5.
- Modo sin límite: 24 elementos, mezcla de tiers por tramo, puntaje por decisión.

M02:
- `scoreCase` con respuestas perfectas = máximo; cada acción dañina resta lo especificado; mínimos en 0.
- `filterTimeline`, `groupTimeline`, `expandRepeat`.
- Golden de `evaluateRule` sobre las 48 configuraciones + las 5 invariantes de §7.6.

M03:
- Propiedades: tasas en [0, 1], `p95` en [120, 5000] para secuencias de acciones aleatorias.
- Golden de los caminos de §8.6.
- Reglas de "ayudó/empeoró" del postmortem.

Progreso:
- `recordResult` (mejor puntaje por modo, `completed` no retrocede), `isProgressV1` con entradas
  corruptas, adaptador con `localStorage` que lanza error.

### 15.2 Componentes (Testing Library)

- Hub: muestra el progreso guardado; cambia y persiste el modo; borrar en dos pasos.
- M01 sin límite: decidir muestra feedback y mueve el foco a "Siguiente".
- M01 tiempo real con un reloj manual inyectado: `1` bloquea el más adelantado del carril 1; las
  teclas no actúan si el foco está fuera del tablero; `visibilitychange` pausa; "Continuar" reanuda.
- M01: el DOM de un paquete sin resolver no contiene su clasificación.
- M02: filtrar anuncia el conteo; enviar el informe muestra la corrección y mueve el foco.
- M03: una acción actualiza la tabla de estado y anuncia el resultado; el postmortem lista las
  acciones en orden.
- Cada pantalla de misión renderiza la etiqueta "Datos simulados".
- Si 11 adopta axe, una verificación por pantalla (hub, cada misión en su estado inicial, cada debrief).

### 15.3 Playwright (un recorrido)

`tests/e2e/cyber-ops.spec.ts`, Chromium escritorio:

1. Abrir `/es/cyber-ops/?seed=2a`, elegir "Sin límite de tiempo".
2. M01: el test importa el motor y el contenido (TS puro) para calcular la secuencia de esa semilla
   y responde correctamente las 24 peticiones solo con teclado.
3. M02: responde los tres casos con la rúbrica correcta.
4. M03: ejecuta el camino de referencia y declara resuelto.
5. Verifica el cierre y que el CTA navega a `/es/security/`.
6. Recarga `/es/cyber-ops/`: las tres misiones aparecen completadas.

Un humo de tiempo real (iniciar, pulsar `1`, pausar con `P`, verificar el estado de pausa) puede
vivir en el mismo archivo. Sin capturas visuales en V1.

### 15.4 Contenido (Vitest)

- Todo `L10n` tiene `es` y `en` no vacíos y distintos (salvo términos marcados como iguales en ambos
  idiomas).
- Ids únicos por colección; `danger` es subcadena de `text`; cada `AttackKind` tiene `fix` y `ref`.
- Tamaños mínimos de las bolsas de M01 (§6.11).
- Toda IP del contenido está en `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` o `10.0.0.0/8`;
  todo dominio termina en `.example`, `.test` o `.invalid`.
- Ningún texto contiene "Wazuh" fuera de las claves de texto puente aprobadas (lista blanca).
- Todo `ExitLink.route` existe en el registro de rutas.

### 15.5 Arquitectura

- ESLint `no-restricted-imports`: `engine/` y `content/` no importan `react`, `react-dom` ni `view/`;
  nada fuera de `src/game/` importa `src/game/**` salvo el módulo de ruta y `entry.ts`.
- `tsc --noEmit` en CI (ya existe el script `typecheck`).

---

## 16. Estructura de carpetas

```text
Frontend/src/game/
  entry.ts                      metadatos para Home y rutas (sin código de juego)
  links.ts                      salidas al portafolio (ExitLink por misión y cierre)
  game.module.css               estilos compartidos (CSS Modules, D1)
  core/
    types.ts                    Locale, L10n, MissionId, Mode, Tier, Step, Engine, MissionResult
    rng.ts  rng.test.ts
    progress.ts  progress.test.ts
    invariant.ts
  platform/
    loop.ts                     bucle rAF de paso fijo (M01)
    storage.ts                  adaptador localStorage + memoria
    seed.ts                     ?seed= o crypto
    usePauseTriggers.ts         visibilidad, fuera de vista, blur
    useLocale.ts                puente con el i18n del sitio (05)
  i18n/
    strings.ts                  textos de interfaz como L10n
  shell/
    CyberOpsHub.tsx
    MissionRoute.tsx            briefing → partida → debrief, ErrorBoundary
    Ending.tsx
    ModeSelect.tsx
    SimulatedBadge.tsx
    LiveRegion.tsx
    ExitLinks.tsx
  missions/
    firewall/
      types.ts  params.ts  engine.ts  engine.test.ts  store.ts
      content/attacks.ts  content/payloads.ts  content/content.test.ts
      view/FirewallMission.tsx  FirewallHud.tsx  Rack.tsx  Board.tsx  Lane.tsx
           Packet.tsx  Inspector.tsx  PauseOverlay.tsx  UntimedRound.tsx  FirewallDebrief.tsx
      firewall.module.css
    detection/
      types.ts  engine.ts  engine.test.ts  scoring.ts  timeline.ts  rules.ts  rules.test.ts
      content/case-fim.ts  content/case-auth.ts  content/auth-dataset.ts  content/content.test.ts
      view/DetectionMission.tsx  AlertHeader.tsx  ContextPanel.tsx  Timeline.tsx  StepNav.tsx
           IocPicker.tsx  KeyEventPicker.tsx  ClassifyStep.tsx  ResponseStep.tsx
           CaseReview.tsx  RuleTuner.tsx  DetectionDebrief.tsx
      detection.module.css
    recovery/
      types.ts  model.ts  model.test.ts  engine.ts  engine.test.ts  postmortem.ts
      content/scenario-cache-keys.ts  content/content.test.ts
      view/RecoveryMission.tsx  IncidentHeader.tsx  SystemDiagram.tsx  SystemTable.tsx
           InspectPanel.tsx  ErrorChart.tsx  ActionList.tsx  DiagnosisSelect.tsx  Postmortem.tsx
      recovery.module.css
Frontend/tests/e2e/cyber-ops.spec.ts
```

El archivo actual `src/game/payloads.ts` se mueve a `missions/firewall/content/` en la Fase 0, con
los cambios de §6.11. Los módulos de ruta (donde 04 los ubique) son wrappers delgados que hacen
`lazy(() => import('…/game/shell/…'))`.

---

## 17. Orden de construcción, recortes y riesgos

### 17.1 Orden recomendado

1. Core + shell + persistencia + M01 (ya tiene diseño y catálogo). Primer playtest.
2. M03 (no depende de 08; es la misión para el CTO).
3. M02 (depende de la redacción y las anclas de 08).
4. Cierre, enlaces de salida definitivos, revisión de textos y DoD global.

### 17.2 Recortes, en orden (si el calendario de 15 aprieta)

| # | Recorte | Qué se pierde | Queda |
|---|---|---|---|
| 1 | Caso 3 de M02 (ajuste de reglas) → V1.1 | La parte de detection engineering | M02 con dos casos (máx. 200) |
| 2 | Inspector de M01 en escritorio (se mantiene en móvil) | Comodidad de lectura en escritorio | Clic y teclas por carril |
| 3 | Gráfico de errores de M03 | Ver la evolución | La tabla de estado |
| 4 | Reglas de "ayudó/empeoró" del postmortem | Feedback personalizado | Postmortem con contenido fijo y la línea de tiempo |
| 5 | Ampliaciones del catálogo (open redirect, CRLF, XXE) | Variedad | El catálogo actual mejorado |

Fuera de V1 por diseño: leaderboard, modo infinito, ~~sonido~~, segundo escenario de M03, compartir
resultado con imagen OG, guardar partidas a medias. (El sonido entró el 2026-10-19: ver G12 en §2.)

### 17.3 Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| El juego consume el tiempo del resto del portafolio | Alta | Alto | Límite de esfuerzo en 15; orden de §17.1; recortes predefinidos |
| Se percibe como gimmick por la audiencia de seguridad | Media | Alto | Diseño sobrio (sin tópicos hacker), exactitud verificada, opcional, salidas a lo real |
| Un error técnico en el contenido (payload, evento de Windows, fórmula) daña la credibilidad más que no tener juego | Media | Alto | Campo `ref` por dato, verificación contra fuente, revisión de César y de una segunda persona técnica |
| Se lee como integración con Wazuh | Baja | Alto | Etiqueta permanente, texto puente, test de "Wazuh" con lista blanca |
| Tiempo real injugable en móvil de gama baja | Media | Medio | Paso fijo, posiciones fuera de React, perfil con CPU 4×; modo sin límite como alternativa |
| Dificultad mal calibrada | Alta | Medio | Parámetros en tablas de datos, criterio de playtest en el DoD |
| Deriva entre ES y EN | Media | Medio | `L10n` obligatorio por tipo; revisión de ambos idiomas en el DoD |
| Enlaces de salida a casos no confirmados | Media | Medio | Ids de ruta + test; candidatos sin confirmar no se publican |
| Mantener tres motores | Baja | Medio | Contrato común (§4.2), sin dependencias, tests deterministas |

---

## 18. Definition of Done global

- [ ] DoD de las tres misiones (§6.14, §7.13, §8.11) cumplidos.
- [ ] Hub, cierre y persistencia funcionando, también sin `localStorage`.
- [ ] Recorrido de Playwright en verde en CI.
- [ ] Presupuestos de §14 verificados y registrados como MEDIDO (herramienta, fecha, método).
- [ ] 0 bytes del juego en el chunk de Home.
- [ ] Revisión de honestidad: etiqueta de simulado en cada pantalla; ningún texto insinúa
      integración real; el texto puente de M02 coincide con 08; IPs y dominios reservados (test).
- [ ] Recorrido completo solo con teclado y con NVDA o VoiceOver.
- [ ] Las entradas desde Home y Security Lab y las salidas a Security Lab y casos de estudio
      resuelven a rutas existentes.
- [ ] ADRs de §20 escritos.
- [ ] César aprobó los textos ES y EN de las tres misiones y del cierre.

---

## 19. Preguntas abiertas para César

| # | Pregunta | Recomendación |
|---|---|---|
| Q1 | ¿Integridad 5 en lugar de 3, ajustable tras playtest? | Sí, 5, con el criterio de §6.14 |
| Q2 | ¿El sistema ficticio usa rutas y logs en inglés (G11)? El catálogo actual está en español | Sí: el payload es código y no se duplica |
| Q3 | ¿El caso 1 de M02 usa nombres reales del laboratorio (la ruta monitoreada; nunca el nombre del equipo) como homenaje explícito, o ficticios? | Ficticios, con el texto puente enlazando a la prueba real |
| Q4 | Frases finales: ¿"Engineering isn't only…" como titular del cierre y "Systems don't fail…" al cierre del postmortem de M03? | Sí (§3.5) |
| Q5 | ¿Cyber Ops en la navegación primaria o solo en Home, Security Lab y footer? (lo decide 02) | Home, Security Lab y footer |
| Q6 | Resuelta por 07: M03 enlaza a los failure modes de Quantum | — |
| Q7 | ¿Planeas implementar la simulación de fuerza bruta en el laboratorio? Si existe antes del lanzamiento, el texto puente de M02 cambia y enlaza la evidencia real | — |
| Q8 | ¿Cuánto tiempo del roadmap se asigna al juego frente al resto del sitio? | Definirlo en 15 antes de empezar |
| Q9 | El laboratorio menciona Sysmon en `architecture/README.md`, pero `simulations/` dice que no hay monitoreo de procesos. ¿Cuál es correcto? (afecta a 08; el juego no menciona Sysmon) | Corregir el README del laboratorio |
| Q10 | ¿Mostrar la semilla en el debrief y admitir `?seed=` en producción? | Sí: inofensivo y útil para reproducir errores |

---

## 20. ADRs que este documento origina (para 10)

En 10, los puntos 1 y 2 se agrupan en ADR-0009 y el punto 3 es ADR-0012.

1. **Motor de juego puro y determinista con vista React, en DOM y no en Canvas.** Contexto: el juego
   consiste en leer texto y debe ser accesible y testeable. Alternativas: Canvas, librería de juegos,
   lógica en componentes.
2. **Progreso del juego solo en `localStorage`.** Contexto: V1 sin backend. Alternativas: backend
   con leaderboard, sin persistencia. Condición de revisión: si se construye backend (14).
3. **Modo sin límite de tiempo como equivalente accesible del tiempo real.** Contexto: WCAG 2.2.1 y
   lectores de pantalla frente a una mecánica en tiempo real. Alternativas: solo ajustar velocidad,
   excepción de "tiempo esencial".
