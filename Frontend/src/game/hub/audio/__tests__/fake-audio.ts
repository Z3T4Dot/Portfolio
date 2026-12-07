// Doble mínimo de Web Audio para los tests (ni Node ni jsdom lo traen): registra lo que el motor crea
// y arranca, sin sonar. Solo implementa lo que usa synth.ts.

export class FakeParam {
  value: number
  /** Destinos pedidos con setTargetAtTime (los fundidos del ambiente). */
  readonly targets: number[] = []
  constructor(value: number) {
    this.value = value
  }
  setValueAtTime(value: number): this {
    this.value = value
    return this
  }
  linearRampToValueAtTime(value: number): this {
    this.value = value
    return this
  }
  exponentialRampToValueAtTime(value: number): this {
    this.value = value
    return this
  }
  setTargetAtTime(value: number): this {
    this.targets.push(value)
    this.value = value
    return this
  }
  cancelScheduledValues(): this {
    return this
  }
}

export class FakeNode {
  readonly context: FakeAudioContext
  readonly outputs: unknown[] = []
  constructor(context: FakeAudioContext) {
    this.context = context
  }
  connect<T>(destination: T): T {
    this.outputs.push(destination)
    return destination
  }
  disconnect(): void {
    this.outputs.length = 0
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1)
}

export class FakeFilter extends FakeNode {
  type = 'lowpass'
  readonly frequency = new FakeParam(350)
  readonly Q = new FakeParam(1)
}

export class FakeSource extends FakeNode {
  onended: (() => void) | null = null
  stopped = false
  start(): void {
    this.context.started.push(this)
  }
  stop(): void {
    this.stopped = true
  }
}

export class FakeOscillator extends FakeSource {
  type = 'sine'
  readonly frequency = new FakeParam(440)
}

export class FakeBuffer {
  readonly length: number
  readonly sampleRate: number
  readonly data: Float32Array
  constructor(length: number, sampleRate: number) {
    this.length = length
    this.sampleRate = sampleRate
    this.data = new Float32Array(length)
  }
  get duration(): number {
    return this.length / this.sampleRate
  }
  getChannelData(): Float32Array {
    return this.data
  }
}

/** Lo que devuelve decodeAudioData: un clip (se distingue del ruido generado en memoria). */
export class ClipBuffer extends FakeBuffer {}

export class FakeBufferSource extends FakeSource {
  buffer: FakeBuffer | null = null
  loop = false
}

export class FakeAudioContext {
  state: AudioContextState = 'suspended'
  currentTime = 0
  readonly sampleRate = 8000
  readonly destination: FakeNode
  /** Cada fuente arrancada, en orden (las del ambiente incluidas). */
  readonly started: FakeSource[] = []
  readonly gains: FakeGain[] = []
  resumes = 0
  constructor() {
    this.destination = new FakeNode(this)
  }
  resume(): Promise<void> {
    this.resumes += 1
    if (this.state !== 'closed') this.state = 'running'
    return Promise.resolve()
  }
  suspend(): Promise<void> {
    if (this.state !== 'closed') this.state = 'suspended'
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.state = 'closed'
    return Promise.resolve()
  }
  createGain(): FakeGain {
    const node = new FakeGain(this)
    this.gains.push(node)
    return node
  }
  createOscillator(): FakeOscillator {
    return new FakeOscillator(this)
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter(this)
  }
  createBufferSource(): FakeBufferSource {
    return new FakeBufferSource(this)
  }
  createBuffer(_channels: number, length: number, sampleRate: number): FakeBuffer {
    return new FakeBuffer(length, sampleRate)
  }
  /** Lo que se le pidió decodificar, en orden. */
  readonly decoded: ArrayBuffer[] = []
  /** Un byte por muestra (8000 bytes = 1 s). Sin bytes falla, como un archivo roto. */
  decodeAudioData(data: ArrayBuffer): Promise<ClipBuffer> {
    this.decoded.push(data)
    if (data.byteLength === 0) return Promise.reject(new Error('EncodingError'))
    return Promise.resolve(new ClipBuffer(data.byteLength, this.sampleRate))
  }
  /** Fuentes de búfer arrancadas que no son ruido (los clips del susurro). */
  get clips(): FakeBufferSource[] {
    return this.started.filter(
      (source): source is FakeBufferSource => source instanceof FakeBufferSource && source.buffer instanceof ClipBuffer,
    )
  }
  /** Fuentes del ambiente (en bucle u osciladores sin parar) que siguen sonando. */
  get looping(): FakeSource[] {
    return this.started.filter((source) => source instanceof FakeBufferSource && source.loop && !source.stopped)
  }
}

/** El doble como AudioContext para el motor (solo implementa lo que el motor usa). */
export const asAudioContext = (fake: FakeAudioContext): AudioContext => fake as unknown as AudioContext

// --- speechSynthesis ---

export class FakeVoice {
  readonly lang: string
  readonly localService: boolean
  readonly name: string
  constructor(lang: string, localService = true, name = lang) {
    this.lang = lang
    this.localService = localService
    this.name = name
  }
}

export class FakeUtterance {
  readonly text: string
  lang = ''
  voice: FakeVoice | null = null
  volume = 1
  rate = 1
  pitch = 1
  onend: (() => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  constructor(text: string) {
    this.text = text
  }
}

/** Como Chrome: cancel() avisa 'interrupted' al enunciado que sonaba. */
export class FakeSpeech {
  voices: FakeVoice[]
  readonly spoken: FakeUtterance[] = []
  current: FakeUtterance | null = null
  cancels = 0
  pending = false
  constructor(voices: FakeVoice[] = []) {
    this.voices = voices
  }
  get speaking(): boolean {
    return this.current !== null
  }
  getVoices(): FakeVoice[] {
    return this.voices
  }
  speak(utterance: FakeUtterance): void {
    this.spoken.push(utterance)
    this.current = utterance
  }
  cancel(): void {
    this.cancels += 1
    const utterance = this.current
    this.current = null
    utterance?.onerror?.({ error: 'interrupted' })
  }
  /** Termina el enunciado que suena. */
  end(): void {
    const utterance = this.current
    this.current = null
    utterance?.onend?.()
  }
  /** Falla el enunciado que suena con ese código. */
  fail(error: string): void {
    const utterance = this.current
    this.current = null
    utterance?.onerror?.({ error })
  }
}

export const asSpeech = (fake: FakeSpeech): SpeechSynthesis => fake as unknown as SpeechSynthesis
export const fakeUtterance = (text: string): SpeechSynthesisUtterance =>
  new FakeUtterance(text) as unknown as SpeechSynthesisUtterance

/** Visibilidad de la página controlable. */
export class FakeVisibility extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible'
  set(state: DocumentVisibilityState): void {
    this.visibilityState = state
    this.dispatchEvent(new Event('visibilitychange'))
  }
}
