"""Renderiza los susurros del PJ: Kokoro-82M -> susurro (LPC) + voz suave -> EQ -> loudness -> MP3.

Dirección del hub de 2026-10-19 ("la voz del PJ es genérica: una lo más humana posible"). Lo llama
scripts/voice/generate.mjs con un archivo de trabajo (JSON) y escribe en stdout un informe JSON con las
medidas de cada clip. No lee speech.ts: el texto llega en el trabajo (speech.ts es la única fuente).

Cadena, por clip (parámetros en DEFAULTS; el trabajo puede pisarlos):
1. Kokoro-82M v1.0 (ONNX, kokoro-onnx) con la voz y la velocidad del idioma. Una voz puede ser una mezcla
   de estilos ("em_alex:0.7,am_michael:0.3").
2. Susurro: análisis LPC por cuadros (Hann de 32 ms, salto de 8 ms, orden 26, ventana de retardo de
   50 Hz) sobre la señal con pre-énfasis; la excitación (el pulso glotal) se reemplaza por ruido blanco
   de la misma energía y se vuelve a filtrar con la envolvente del cuadro (solapamiento y suma). Una
   des-énfasis parcial (`tilt`) deja el brillo de un susurro sin silbar.
3. Mezcla: el susurro más la voz original, `voiced_db` dB por debajo (a igual loudness): queda una voz
   baja y aireada que se sigue entendiendo (la voz da la altura; el susurro, el aire).
4. EQ suave: pasaaltos de 90 Hz, un estante de -2 dB sobre 6 kHz y pasabajos de 10,5 kHz (el ruido
   alto es lo que peor comprime el MP3).
5. Loudness integrada (ITU-R BS.1770-4, con compuertas) a `target_lufs` y pico verdadero (x4) bajo
   `peak_dbtp`; fundidos cortos y silencio al principio y al final.
6. MP3 mono a 24 kHz (lameenc), CBR: lo decodifican todos los navegadores con decodeAudioData.

Requisitos (requirements.txt): kokoro-onnx, lameenc, numpy, scipy. `miniaudio`, si está, decodifica el
MP3 de vuelta para medir el pico y la duración reales.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

import numpy as np
from scipy import linalg, signal

SR = 24_000  # Kokoro-82M genera a 24 kHz.

DEFAULTS: dict[str, float] = {
    # Susurro (LPC)
    "lpc_order": 26,  # 2 + kHz de muestreo: dos polos por formante hasta 12 kHz
    "frame_ms": 32,
    "hop_div": 4,  # salto = cuadro / 4 (75 % de solapamiento)
    "lag_hz": 50,  # ventana de retardo: ensancha un poco los formantes (menos "campana")
    "preemphasis": 0.97,
    "tilt": 0.8,  # des-énfasis parcial del susurro (0 = brillante, 0,97 = como la voz)
    # Mezcla
    "voiced_db": -4.0,  # la voz original, por debajo del susurro (a igual loudness): HNR ~0 dB
    # EQ
    "highpass_hz": 90,
    "shelf_hz": 6000,
    "shelf_db": -2.0,
    "lowpass_hz": 10_500,
    # Compresor (sobre la mezcla a target_lufs): parejo entre sílabas, sin picos sueltos
    "comp_threshold_db": -22.0,  # RMS de 10 ms, en dBFS
    "comp_ratio": 2.5,
    "comp_knee_db": 6.0,
    "comp_attack_ms": 8,
    "comp_release_ms": 100,
    # Nivel y bordes
    "target_lufs": -20.0,
    "peak_dbtp": -2.0,  # margen para el sobrepico del MP3 (~1 dB medido)
    "fade_in_ms": 15,
    "fade_out_ms": 60,
    "lead_ms": 40,
    "tail_ms": 150,
    # MP3
    "bitrate_kbps": 48,
    "lame_quality": 2,  # algoritmo de LAME: 2 = alta calidad (0 mejor, 9 peor)
}


# --- TTS -------------------------------------------------------------------------------------------


def load_tts(models: Path) -> Any:
    from kokoro_onnx import Kokoro  # import tardío: el análisis no lo necesita

    return Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))


def voice_style(kokoro: Any, spec: str) -> np.ndarray:
    """El estilo de Kokoro (510 x 1 x 256) de una voz.

    - "em_alex": una voz de voices-v1.0.bin.
    - "em_alex:0.7,am_michael:0.3": mezcla con pesos.
    - "em_alex/am_puck": timbre de la primera y prosodia de la segunda. Kokoro (StyleTTS 2) le pasa
      estilo[:128] al decodificador (el timbre) y estilo[128:] al predictor de duración, altura y
      energía (la prosodia): la misma persona puede hablar otro idioma con la prosodia de un nativo.
    """
    if "/" in spec:
        timbre, prosody = spec.split("/", 1)
        a, b = voice_style(kokoro, timbre), voice_style(kokoro, prosody)
        return np.concatenate([a[..., :128], b[..., 128:]], axis=-1)
    parts: list[tuple[str, float]] = []
    for item in spec.split(","):
        name, _, weight = item.strip().partition(":")
        if name not in kokoro.voices:
            raise SystemExit(f"render: la voz {name!r} no existe en voices-v1.0.bin")
        parts.append((name, float(weight) if weight else 1.0))
    total = sum(weight for _, weight in parts)
    return sum(kokoro.voices[name] * (weight / total) for name, weight in parts).astype(np.float32)


def synthesize(kokoro: Any, text: str, voice: str, lang: str, speed: float) -> np.ndarray:
    audio, sample_rate = kokoro.create(text, voice=voice_style(kokoro, voice), speed=speed, lang=lang)
    if sample_rate != SR:
        raise SystemExit(f"render: Kokoro devolvió {sample_rate} Hz (se esperaba {SR})")
    return np.asarray(audio, dtype=np.float64)


# --- Susurro ---------------------------------------------------------------------------------------


def whisperize(x: np.ndarray, rng: np.random.Generator, p: dict[str, float]) -> np.ndarray:
    """Reemplaza la excitación por ruido con la envolvente LPC de cada cuadro (solapamiento y suma)."""
    order = int(p["lpc_order"])
    n = int(round(p["frame_ms"] * SR / 1000))
    n += n % 2
    hop = n // int(p["hop_div"])
    window = signal.windows.hann(n, sym=False)
    mean_w2 = float(np.mean(window**2))
    lag = np.exp(-0.5 * (2 * math.pi * p["lag_hz"] * np.arange(order + 1) / SR) ** 2)
    warm = 4 * order  # el filtro arranca antes del cuadro: sin transitorio en el borde

    emphasized = signal.lfilter([1.0, -p["preemphasis"]], [1.0], x)
    padded = np.concatenate([np.zeros(n), emphasized, np.zeros(2 * n)])
    out = np.zeros_like(padded)
    for start in range(0, len(padded) - n, hop):
        frame = padded[start : start + n] * window
        r = np.array([np.dot(frame[: n - k], frame[k:]) for k in range(order + 1)])
        if r[0] < 1e-10:
            continue
        r *= lag
        r[0] *= 1.0 + 1e-6  # corrección de ruido blanco: Toeplitz bien condicionada
        alpha = linalg.solve_toeplitz(r[:order], r[1:])
        error = max(float(r[0] - np.dot(alpha, r[1:])), 1e-12)
        sigma = math.sqrt(error / n / mean_w2)  # potencia de la excitación sin la ventana
        noise = rng.standard_normal(n + warm) * sigma
        shaped = signal.lfilter([1.0], np.concatenate([[1.0], -alpha]), noise)[warm:]
        out[start : start + n] += shaped * window
    out /= math.sqrt(float(np.sum(window**2)) / hop)  # suma incoherente de cuadros de ruido
    out = out[n : n + len(x)]
    return signal.lfilter([1.0], [1.0, -p["tilt"]], out) if p["tilt"] > 0 else out


# --- Filtros y nivel --------------------------------------------------------------------------------


def high_shelf(freq: float, gain_db: float) -> tuple[np.ndarray, np.ndarray]:
    """Estante alto de RBJ (pendiente 1)."""
    a = 10 ** (gain_db / 40)
    w0 = 2 * math.pi * freq / SR
    alpha = math.sin(w0) / 2 * math.sqrt(2)
    cos = math.cos(w0)
    b = [
        a * ((a + 1) + (a - 1) * cos + 2 * math.sqrt(a) * alpha),
        -2 * a * ((a - 1) + (a + 1) * cos),
        a * ((a + 1) + (a - 1) * cos - 2 * math.sqrt(a) * alpha),
    ]
    den = [
        (a + 1) - (a - 1) * cos + 2 * math.sqrt(a) * alpha,
        2 * ((a - 1) - (a + 1) * cos),
        (a + 1) - (a - 1) * cos - 2 * math.sqrt(a) * alpha,
    ]
    return np.array(b) / den[0], np.array(den) / den[0]


def equalize(x: np.ndarray, p: dict[str, float]) -> np.ndarray:
    y = signal.sosfilt(signal.butter(2, p["highpass_hz"], "highpass", fs=SR, output="sos"), x)
    if p["shelf_db"]:
        y = signal.lfilter(*high_shelf(p["shelf_hz"], p["shelf_db"]), y)
    return signal.sosfilt(signal.butter(4, p["lowpass_hz"], "lowpass", fs=SR, output="sos"), y)


def compress(x: np.ndarray, p: dict[str, float]) -> np.ndarray:
    """Compresor de RMS (10 ms) con rodilla suave y ataque/relajación de un polo sobre la ganancia."""
    window = int(0.01 * SR)
    power = signal.lfilter(np.ones(window) / window, [1.0], x**2)
    level = 10 * np.log10(np.maximum(power, 1e-12))
    over = level - p["comp_threshold_db"]
    knee = p["comp_knee_db"]
    slope = 1 - 1 / p["comp_ratio"]
    reduction = np.where(
        over <= -knee / 2,
        0.0,
        np.where(over >= knee / 2, slope * over, slope * (over + knee / 2) ** 2 / (2 * knee)),
    )
    attack = math.exp(-1 / (p["comp_attack_ms"] * SR / 1000))
    release = math.exp(-1 / (p["comp_release_ms"] * SR / 1000))
    smooth = np.empty_like(reduction)
    state = 0.0
    for i, target in enumerate(reduction):
        coefficient = attack if target > state else release
        state = coefficient * state + (1 - coefficient) * target
        smooth[i] = state
    return x * 10 ** (-smooth / 20)


def k_weighting(x: np.ndarray) -> np.ndarray:
    """Filtro K de BS.1770 (coeficientes de libebur128, válidos a cualquier frecuencia de muestreo)."""
    k = math.tan(math.pi * 1681.974450955533 / SR)
    vh = 10 ** (3.999843853973347 / 20)
    vb = vh**0.4996667741545416
    q = 0.7071752369554196
    a0 = 1 + k / q + k * k
    shelf_b = [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0]
    shelf_a = [1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
    k = math.tan(math.pi * 38.13547087602444 / SR)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    high_a = [1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
    return signal.lfilter([1.0, -2.0, 1.0], high_a, signal.lfilter(shelf_b, shelf_a, x))


def loudness(x: np.ndarray) -> float:
    """Loudness integrada en LUFS (BS.1770-4: bloques de 400 ms, compuertas de -70 LUFS y -10 LU)."""
    y = k_weighting(x)
    block, step = int(0.4 * SR), int(0.1 * SR)
    if len(y) < block:
        y = np.concatenate([y, np.zeros(block - len(y))])
    z = np.array([np.mean(y[i : i + block] ** 2) for i in range(0, len(y) - block + 1, step)])
    levels = -0.691 + 10 * np.log10(np.maximum(z, 1e-20))
    absolute = z[levels > -70]
    if len(absolute) == 0:
        return -math.inf
    relative = -0.691 + 10 * math.log10(float(np.mean(absolute))) - 10
    gated = z[(levels > -70) & (levels > relative)]
    return -0.691 + 10 * math.log10(float(np.mean(gated)))


def true_peak_db(x: np.ndarray) -> float:
    """Pico verdadero aproximado: sobremuestreo x4."""
    peak = float(np.max(np.abs(signal.resample_poly(x, 4, 1))))
    return 20 * math.log10(max(peak, 1e-12))


def gain_to(x: np.ndarray, target_lufs: float) -> np.ndarray:
    return x * 10 ** ((target_lufs - loudness(x)) / 20)


def edges(x: np.ndarray, p: dict[str, float]) -> np.ndarray:
    """Fundidos de coseno elevado y silencio al principio y al final (el MP3 rellena el último cuadro)."""
    y = x.copy()
    fade_in = int(p["fade_in_ms"] * SR / 1000)
    fade_out = int(p["fade_out_ms"] * SR / 1000)
    y[:fade_in] *= 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, fade_in))
    y[-fade_out:] *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, fade_out))
    lead = np.zeros(int(p["lead_ms"] * SR / 1000))
    tail = np.zeros(int(p["tail_ms"] * SR / 1000))
    return np.concatenate([lead, y, tail])


# --- Medidas ----------------------------------------------------------------------------------------


def periodicity(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Por cuadro de 40 ms: el pico de autocorrelación normalizada entre 75 y 400 Hz y la energía."""
    n, hop = int(0.04 * SR), int(0.01 * SR)
    window = signal.windows.hann(n, sym=False)
    lo, hi = SR // 400, SR // 75
    size = 1 << (2 * n - 1).bit_length()
    w_ac = np.fft.irfft(np.abs(np.fft.rfft(window, size)) ** 2)[: hi + 1]
    w_ac /= w_ac[0]
    peaks, energy = [], []
    for start in range(0, len(x) - n, hop):
        frame = x[start : start + n] * window
        ac = np.fft.irfft(np.abs(np.fft.rfft(frame, size)) ** 2)[: hi + 1]
        energy.append(ac[0])
        if ac[0] <= 1e-12:
            peaks.append(0.0)
            continue
        normalized = (ac / ac[0]) / np.maximum(w_ac, 1e-3)  # corrección de Boersma (1993)
        peaks.append(float(np.clip(np.max(normalized[lo:hi]), 0.0, 0.999)))
    return np.array(peaks), np.array(energy)


def hnr_db(x: np.ndarray, voiced: np.ndarray) -> float:
    """HNR mediana (dB) en los cuadros que eran sonoros en la voz original (`voiced`)."""
    peaks, _ = periodicity(x)
    peaks = peaks[: len(voiced)][voiced[: len(peaks)]]
    if len(peaks) == 0:
        return math.nan
    return float(np.median(10 * np.log10(np.maximum(peaks, 1e-3) / (1 - peaks))))


def voiced_frames(x: np.ndarray) -> np.ndarray:
    peaks, energy = periodicity(x)
    loud = energy > np.max(energy) * 10 ** (-35 / 10)
    return (peaks > 0.6) & loud


def centroid_hz(x: np.ndarray) -> float:
    freqs, power = signal.welch(x, SR, nperseg=1024)
    return float(np.sum(freqs * power) / np.sum(power))


# --- MP3 -------------------------------------------------------------------------------------------


def encode_mp3(x: np.ndarray, p: dict[str, float]) -> bytes:
    import lameenc

    encoder = lameenc.Encoder()
    encoder.set_channels(1)
    encoder.set_in_sample_rate(SR)
    encoder.set_out_sample_rate(SR)
    encoder.set_bit_rate(int(p["bitrate_kbps"]))
    encoder.set_quality(int(p["lame_quality"]))
    pcm = np.round(np.clip(x, -1.0, 1.0) * 32767).astype("<i2").tobytes()
    return bytes(encoder.encode(pcm) + encoder.flush())


def decoded(mp3: bytes) -> dict[str, float] | None:
    """Pico y duración del MP3 decodificado (solo si `miniaudio` está instalado)."""
    try:
        import miniaudio
    except ImportError:
        return None
    # Sin sample_rate, miniaudio convierte a 44,1 kHz estéreo.
    sound = miniaudio.decode(mp3, output_format=miniaudio.SampleFormat.FLOAT32, nchannels=1, sample_rate=SR)
    samples = np.frombuffer(sound.samples, dtype=np.float32).astype(np.float64)
    return {
        "durationS": round(len(samples) / SR, 3),
        "peakDbfs": round(20 * math.log10(max(float(np.max(np.abs(samples))), 1e-12)), 2),
        "lufs": round(loudness(samples), 2),
    }


# --- Clip -------------------------------------------------------------------------------------------


def render(raw: np.ndarray, seed: int, p: dict[str, float]) -> tuple[np.ndarray, dict[str, float]]:
    """De la voz de Kokoro al clip final (antes del MP3), con sus medidas."""
    rng = np.random.default_rng(seed)
    whisper = whisperize(raw, rng, p)
    level = loudness(raw)
    mixed = gain_to(whisper, level) + gain_to(raw, level) * 10 ** (p["voiced_db"] / 20)
    shaped = compress(gain_to(equalize(mixed, p), p["target_lufs"]), p)
    out = gain_to(edges(shaped, p), p["target_lufs"])
    peak = true_peak_db(out)
    if peak > p["peak_dbtp"]:
        out *= 10 ** ((p["peak_dbtp"] - peak) / 20)
    voiced = voiced_frames(raw)
    metrics = {
        "durationS": round(len(out) / SR, 3),
        "lufs": round(loudness(out), 2),
        "truePeakDbtp": round(true_peak_db(out), 2),
        "hnrRawDb": round(hnr_db(raw, voiced), 2),
        "hnrDb": round(hnr_db(out[int(p["lead_ms"] * SR / 1000) :], voiced), 2),
        "centroidRawHz": round(centroid_hz(raw)),
        "centroidHz": round(centroid_hz(out)),
    }
    return out, metrics


def write_wav(path: Path, x: np.ndarray) -> None:
    import wave

    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(SR)
        file.writeframes(np.round(np.clip(x, -1.0, 1.0) * 32767).astype("<i2").tobytes())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("job", type=Path, help="trabajo JSON de generate.mjs")
    parser.add_argument("--wav", action="store_true", help="también escribe la voz cruda y el clip en WAV")
    args = parser.parse_args()

    job = json.loads(args.job.read_text(encoding="utf-8"))
    params = {**DEFAULTS, **job.get("processing", {})}
    out_dir = Path(job["out"])
    out_dir.mkdir(parents=True, exist_ok=True)
    kokoro = load_tts(Path(job["models"]))

    report = []
    for clip in job["clips"]:
        raw = synthesize(kokoro, clip["say"], clip["voice"], clip["lang"], float(clip["speed"]))
        final, metrics = render(raw, int(clip["seed"]), params)
        mp3 = encode_mp3(final, params)
        (out_dir / f"{clip['id']}.mp3").write_bytes(mp3)
        if args.wav:
            write_wav(out_dir / f"{clip['id']}.raw.wav", raw)
            write_wav(out_dir / f"{clip['id']}.wav", final)
        report.append({"id": clip["id"], "bytes": len(mp3), **metrics, "decoded": decoded(mp3)})
        print(f"render: {clip['id']} {len(mp3)} B {metrics['durationS']} s", file=sys.stderr)

    json.dump({"params": params, "clips": report}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
