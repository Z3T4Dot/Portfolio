# Voz del PJ (Cyber Ops)

El PJ susurra lo que le falta al llegar a la sala o al entrar al PC (líneas en `src/game/hub/speech.ts`).
Antes se decía con `speechSynthesis`, y en Brave sobre Windows (sin las voces de red de Google) eso es la
voz SAPI robótica. Dirección del dueño, 2026-10-19: "la voz del PJ es genérica, una lo más humana
posible". Ahora cada línea es un clip pre-renderizado con un TTS neuronal abierto, igual en todos los
navegadores.

- `generate.mjs`: lee las líneas de `speech.ts` (la única fuente del texto), decide qué clips están
  viejos, llama a `render.py`, deja los MP3 en `public/voice/` (nombre con la huella del contenido) y
  escribe `src/game/hub/audio/voice-manifest.ts`.
- `render.py`: Kokoro-82M → susurro → EQ → compresor → loudness → MP3, y mide cada clip.
- `requirements.txt`: el entorno de Python, con versiones fijas.
- `public/voice/CREDITS.txt`: modelo, voces y licencias.

## Regenerar

Cuando cambia o se agrega una línea en `speech.ts`, el test
`src/game/hub/audio/__tests__/voice-manifest.test.ts` falla (también lo hace
`node scripts/voice/generate.mjs --check`, que no necesita Python). Solo se rinde lo que cambió: texto,
voz, velocidad, pronunciación, parámetros o el propio `render.py`.

1. Entorno de Python fuera del repo (probado con Python 3.14 en Windows). En Windows, la carpeta del
   venv tiene que tener una ruta corta: onnxruntime trae rutas largas y pip falla pasados los 260
   caracteres.

   ```sh
   py -3.14 -m venv C:\tmp\voice-venv
   C:\tmp\voice-venv\Scripts\python -m pip install -r scripts/voice/requirements.txt
   ```

2. Modelo y voces de Kokoro v1.0 en ONNX, fuera del repo (unos 350 MB):

   ```sh
   curl -L -o C:\tmp\kokoro\kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
   curl -L -o C:\tmp\kokoro\voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
   ```

   sha256 con los que se generaron los clips actuales: `kokoro-v1.0.onnx` `7d5df8ec…3636a6c5`,
   `voices-v1.0.bin` `bca610b8…f1fbf7d`.

3. Desde `Frontend/`:

   ```sh
   VOICE_PYTHON=C:/tmp/voice-venv/Scripts/python.exe VOICE_MODELS=C:/tmp/kokoro node scripts/voice/generate.mjs
   ```

   Opciones: `--check` (solo verifica), `--force` (todo), `--only pc-os.es,wifi` (re-rinde esas),
   `--voice-es`, `--voice-en`, `--speed-es`, `--speed-en` (probar otra voz), `--keep` (deja la carpeta
   de trabajo), `--wav` (además deja ahí la voz cruda y el clip en WAV, para escuchar). El resumen
   imprime bytes, duración, LUFS, pico verdadero y HNR por clip.

4. `npx vitest run src/game/hub/audio` y escuchar los clips nuevos. Se versionan `public/voice/*.mp3` y
   `voice-manifest.ts`. Los clips que ya no están en el manifiesto se borran solos.

El render es determinista: volver a rendir un clip sin cambios da el mismo MP3, byte a byte (comprobado
con `--only pc-os.es`). El ruido del susurro tiene una semilla fija por línea.

## Voz elegida

| Idioma | Voz (Kokoro v1.0)                                       | Velocidad |
| ------ | ------------------------------------------------------- | --------- |
| es     | `em_alex`                                               | 0,9       |
| en     | `em_alex/am_fenrir`: timbre de Alex, prosodia de Fenrir | 0,9       |

Kokoro (StyleTTS 2) le pasa `estilo[:128]` al decodificador (el timbre) y `estilo[128:]` al predictor de
duración, altura y energía (la prosodia). Con `timbre/prosodia`, la misma persona habla inglés con la
entonación de un nativo. Medido con un modelo de hablante (WeSpeaker ResNet34, coseno, sobre las cuatro
líneas de cada idioma, voz cruda):

| es `em_alex` contra en…                    | Similitud     | WER en inglés |
| ------------------------------------------ | ------------- | ------------- |
| `am_fenrir` (la nativa más parecida)       | 0,667         | 0 %           |
| `am_puck` / `am_michael`                   | 0,621 / 0,639 | 0 %           |
| mezcla `am_puck:0.5,em_alex:0.5`           | 0,785         | 0 %           |
| **`em_alex/am_fenrir`**                    | **0,874**     | **0 %**       |
| (la misma voz consigo misma, otras frases) | 0,93–0,94     |               |

F0 mediana: 129 Hz en español, 133 Hz en inglés. Se eligió voz masculina: el PJ no tiene género marcado y
el sitio es del dueño. Alternativa femenina medida: `ef_dora` + `ef_dora/bf_emma` (0,855).

Pronunciación (`SAY_AS` en `generate.mjs`; no cambia el texto que se muestra ni su huella): en español,
"wifi" se dice "uaifai", y "…" se pasa como "." porque Kokoro convertía "red… la" en una vocal corta sin
pausa (el reconocedor oía "red y la"). En inglés, "…" ya hace la pausa.

## Cadena (`render.py`, `DEFAULTS`)

1. Kokoro-82M v1.0 (ONNX), 24 kHz.
2. Susurro por LPC: cuadros Hann de 32 ms con salto de 8 ms, orden 26, ventana de retardo de 50 Hz,
   pre-énfasis 0,97. La excitación se reemplaza por ruido blanco de la misma energía con la envolvente
   del cuadro; des-énfasis parcial 0,8.
3. Mezcla: el susurro más la voz original 4 dB por debajo (a igual loudness). Es la voz baja y aireada,
   con la entonación todavía audible.
4. EQ: pasaaltos de 90 Hz, estante de -2 dB sobre 6 kHz, pasabajos de 10,5 kHz.
5. Compresor de RMS: 10 ms, umbral de -22 dBFS, 2,5:1, rodilla de 6 dB, ataque de 8 ms y relajación de
   100 ms. Deja parejas las sílabas acentuadas.
6. Loudness integrada de -20 LUFS (ITU-R BS.1770-4, con compuertas) y pico verdadero (x4) ≤ -2 dBTP,
   con margen para el sobrepico del MP3. Fundidos de 15/60 ms; 40 ms de silencio antes y 150 ms
   después.
7. MP3 mono a 24 kHz, CBR de 48 kbps (lameenc, calidad 2). Lo decodifican todos los navegadores.

## Medidas (clips actuales)

| Clip           | KB        | s        | LUFS  | dBTP | HNR dB |
| -------------- | --------- | -------- | ----- | ---- | ------ |
| pc-os.es       | 18,7      | 3,13     | -20,0 | -2,5 | 1,2    |
| pc-os.en       | 22,8      | 3,82     | -20,0 | -5,3 | 0,8    |
| wifi.es        | 29,0      | 4,88     | -20,0 | -3,2 | 0,1    |
| wifi.en        | 27,3      | 4,58     | -20,0 | -4,6 | 0,3    |
| server-os.es   | 29,4      | 4,95     | -20,0 | -3,3 | 0,0    |
| server-os.en   | 25,9      | 4,35     | -20,0 | -4,3 | 0,1    |
| server-down.es | 17,2      | 2,88     | -20,0 | -3,6 | -0,2   |
| server-down.en | 14,3      | 2,39     | -20,0 | -5,0 | -0,3   |
| **Total**      | **184,5** | **31,0** |       |      |        |

- HNR (relación armónico/ruido mediana en los tramos que eran sonoros): la voz cruda de Kokoro da
  8,3 dB, el susurro solo -1,4 dB y la mezcla queda en 0 dB más o menos: un susurro con algo de voz.
- Inteligibilidad, sobre el MP3 decodificado: faster-whisper `small` y `base` transcriben las 8 líneas
  sin un error (WER 0 %). El susurro solo también quedaba en 0,9 %, así que hay margen.
- Picos del MP3 decodificado: entre -6,1 y -3,3 dBFS.
- En el motor, el clip pasa por una ganancia de 2,5 y por el maestro (0,25): sale a unos -24 LUFS, cerca
  de la voz del sistema a volumen 0,45.

## En el navegador (`src/game/hub/audio/whisper.ts`)

- Primero el clip: se descarga con `fetch` recién cuando la línea está por decirse. Si la línea espera
  el primer gesto, se descarga cuando la página queda ociosa. Se decodifica con `decodeAudioData` (con
  caché) y suena por el maestro con el ambiente bajo. Sin `<audio>`: alcanza con `connect-src 'self'`,
  y `media-src` sigue en `'none'`.
- Si el clip no existe, su huella no coincide con el texto actual, falla, tarda más de 3 s o no hay Web
  Audio, habla la voz del sistema. Se elige por calidad: Natural, Neural, Online, Premium, Enhanced,
  Google o "network" primero; eSpeak, SAPI "Desktop" y las voces de fantasía de macOS al final. Si
  tampoco hay voz, el murmullo.
- `/voice/*` lleva `Cache-Control: public, max-age=31536000, immutable` (`scripts/lib/headers.ts`).

## Lo que no se pudo verificar

Nadie escuchó los clips todavía: la elección y los parámetros salen de medidas (WER, HNR, similitud de
hablante, loudness), no del oído. Si suenan raros, lo primero que hay que probar es `voiced_db` (más voz:
-2 o 0; más susurro: -8) y la velocidad. Safari real (macOS, iOS) no se probó: el WebKit de Playwright
en Windows no trae Web Audio. Chromium y Firefox sí: el clip se descarga, se decodifica y suena, sin
errores de CSP.
