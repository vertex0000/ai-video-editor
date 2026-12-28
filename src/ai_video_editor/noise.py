"""Takes the noise out of a recording: fans, traffic, hiss. The speech stays. Everything runs on this computer.

The AI is DeepFilterNet3 by Hendrik Schröter and others (github.com/Rikorose/DeepFilterNet, MIT or Apache 2.0). Its three
networks come with the app (see windows/build.ps1); the arithmetic around them follows the original's libDF.
"""

from __future__ import annotations

import os
from fractions import Fraction
from functools import lru_cache
from pathlib import Path

import av
import numpy as np

MODELS = Path(__file__).parent / "noise_ai"
RATE, FFT, HOP, ERB, DEEP, ORDER, AHEAD = 48000, 960, 480, 32, 96, 5, 2
KEEP = 0.99  # the memory of the running averages
CHUNK, WARM = 3000, 200  # frames of 10 ms: work in pieces of 30 s, each starting 2 s early so that the networks have settled
LEFT = 10 ** (-24 / 20)  # so much of the noise stays, or the pauses would sound dead


def here() -> bool:
    return all((MODELS / f"{n}.onnx").is_file() for n in ("enc", "erb_dec", "df_dec"))


@lru_cache(maxsize=1)
def _nets():
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = max(1, (os.cpu_count() or 2) - 1)  # the window must stay usable
    return [onnxruntime.InferenceSession(str(MODELS / f"{n}.onnx"), options, providers=["CPUExecutionProvider"]) for n in ("enc", "erb_dec", "df_dec")]


@lru_cache(maxsize=1)
def _bands() -> np.ndarray:
    """How many of the 481 frequencies belong to each of the 32 bands, which get wider upwards like in the ear."""
    erb = lambda f: 9.265 * np.log1p(f / (24.7 * 9.265))  # noqa: E731
    out, before, over = [], 0, 0
    for i in range(1, ERB + 1):
        upto = round(24.7 * 9.265 * (np.exp(i * erb(RATE / 2) / ERB / 9.265) - 1) / (RATE / FFT))
        n = upto - before - over
        over, n = (2 - n, 2) if n < 2 else (0, n)
        out.append(n)
        before = upto
    out[-1] += FFT // 2 + 1 - sum(out)
    return np.array(out)


def _window() -> np.ndarray:
    return np.sin(0.5 * np.pi * np.sin(np.pi * (np.arange(FFT) + 0.5) / FFT) ** 2).astype(np.float32)


def _running(x: np.ndarray, start: np.ndarray) -> np.ndarray:
    """The slowly moving average of every column up to each row."""
    out, now = np.empty_like(x), start.astype(np.float32)
    for i, row in enumerate(x):
        now = row * (1 - KEEP) + now * KEEP
        out[i] = now
    return out


def clean(sound: np.ndarray, on_part=lambda share: None) -> np.ndarray:
    """sound: one channel, float32, 48 kHz. Gives the same length back."""
    enc, erb_dec, df_dec = _nets()
    window, bands = _window(), _bands()
    count = len(sound) // HOP + 2
    padded = np.zeros((count + 1) * HOP, np.float32)
    # the networks were trained on speech of usual loudness and take very quiet speech for noise
    loud = np.sqrt(np.percentile((sound[:len(sound) // HOP * HOP].reshape(-1, HOP) ** 2).mean(axis=1), 95)) if len(sound) >= HOP else 0
    gain = float(np.clip(0.12 / loud, 0.2, 60)) if loud > 1e-5 else 1.0
    padded[HOP:HOP + len(sound)] = sound * gain
    out = np.zeros_like(padded)
    edges = np.concatenate([[0], np.cumsum(bands)[:-1]])
    for at in range(0, count, CHUNK):
        first, last = max(0, at - WARM), min(count, at + CHUNK)
        extra = min(count, last + AHEAD)  # the networks answer two frames late
        frames = np.lib.stride_tricks.sliding_window_view(padded, FFT)[::HOP][first:extra]
        spec = (np.fft.rfft(frames * window, axis=1) * (2 * HOP / FFT ** 2)).astype(np.complex64)
        power = np.add.reduceat(np.abs(spec) ** 2, edges, axis=1) / bands
        level = 10 * np.log10(power + 1e-10).astype(np.float32)
        erb = (level - _running(level, np.linspace(-60, -90, ERB))) / 40
        deep = spec[:, :DEEP]
        deep = deep / np.sqrt(_running(np.abs(deep), np.linspace(1e-3, 1e-4, DEEP)))
        pad = lambda a: np.concatenate([a[AHEAD:], np.zeros_like(a[:AHEAD])])  # noqa: E731
        erb, deep = pad(erb), pad(deep)
        got = dict(zip([o.name for o in enc.get_outputs()], enc.run(None, {
            "feat_erb": erb[None, None].astype(np.float32), "feat_spec": np.stack([deep.real, deep.imag])[None].astype(np.float32)})))
        mask = erb_dec.run(None, {k: got[k] for k in ("emb", "e3", "e2", "e1", "e0")})[0][0, 0]
        coefs = df_dec.run(None, {k: got[k] for k in ("emb", "c0")})[0][0]
        coefs = coefs.reshape(len(spec), DEEP, ORDER, 2)
        coefs = coefs[..., 0] + 1j * coefs[..., 1]
        better = spec * np.repeat(mask, bands, axis=1)
        near = np.pad(spec[:, :DEEP], ((ORDER - 1 - AHEAD, AHEAD), (0, 0)))
        better[:, :DEEP] = sum(near[i:i + len(spec)] * coefs[:, :, i] for i in range(ORDER))
        better = better * (1 - LEFT) + spec * LEFT
        parts = np.fft.irfft(better / (2 * HOP / FFT ** 2), FFT, axis=1).astype(np.float32) * window
        for i in range(at, last):
            out[i * HOP:i * HOP + FFT][:len(out) - i * HOP] += parts[i - first][:len(out) - i * HOP]
        on_part(last / count)
    return out[HOP:HOP + len(sound)] / gain


def clean_video(path: str, out_folder: str, on_status=lambda text, value=None: None) -> Path:
    """The same video with its sound cleaned; the picture is copied as it is. Gives the new file."""
    say = "Taking the noise out of the sound"
    on_status(say, 0.0)
    with av.open(path) as f:
        if not f.streams.audio:
            raise ValueError("This video has no sound to clean.")
        sides = min(2, f.streams.audio[0].codec_context.channels or 1)
        resampler = av.AudioResampler("fltp", "stereo" if sides == 2 else "mono", RATE)
        begins, parts, have = None, [], 0
        for frame in f.decode(f.streams.audio[0]):
            if begins is None:
                begins = max(0.0, frame.time or 0.0)
            elif frame.time is not None and (gap := round((frame.time - begins) * RATE) - have) > RATE // 20:  # a hole in the sound must stay one, or the rest comes too early
                parts.append(np.zeros((sides, gap), np.float32))
                have += gap
            for got in resampler.resample(frame):
                parts.append(got.to_ndarray())
                have += parts[-1].shape[1]
        parts += [got.to_ndarray() for got in resampler.resample(None)]
        web = "webm" in f.format.name and f.streams.video and f.streams.video[0].codec_context.name in ("vp8", "vp9", "av1", "libdav1d", "libvpx", "libvpx-vp9", "libaom-av1")
    sound = np.concatenate(parts, axis=1).astype(np.float32) if parts else np.zeros((sides, 0), np.float32)
    del parts
    if sides == 2 and np.abs(sound[0] - sound[1]).max(initial=0) < 1e-3:  # the same on both sides, as from most phones
        sound = np.repeat(clean(sound[0], lambda k: on_status(say, k * 0.95))[None], 2, axis=0)
    else:
        sound = np.stack([clean(one, lambda k, i=i: on_status(say, (i + k) / sides * 0.95)) for i, one in enumerate(sound)])
    np.clip(sound, -1, 1, out=sound)

    target = Path(out_folder) / f"{Path(path).stem}-clean.{'webm' if web else 'mp4'}"
    with av.open(path) as f, av.open(str(target), "w", options={} if web else {"movflags": "faststart"}) as to:
        picture = f.streams.video[0] if f.streams.video else None
        copy = to.add_stream_from_template(picture) if picture else None
        voice = to.add_stream("libopus" if web else "aac", rate=RATE, layout="stereo" if sides == 2 else "mono")
        voice.bit_rate = 192_000 if sides == 2 else 128_000

        def pieces():
            size = 1024 if not web else 960
            for at in range(0, sound.shape[1], size):
                frame = av.AudioFrame.from_ndarray(np.ascontiguousarray(sound[:, at:at + size]), format="fltp", layout="stereo" if sides == 2 else "mono")
                frame.sample_rate, frame.pts = RATE, round((begins or 0) * RATE) + at
                frame.time_base = Fraction(1, RATE)
                yield (at / RATE) + (begins or 0), voice.encode(frame)
            yield float("inf"), voice.encode(None)

        waiting = pieces()
        reached = -1.0
        for packet in f.demux(picture) if picture else ():
            if packet.dts is None:
                continue
            now = float(packet.dts * packet.time_base)
            while reached < now:  # picture and sound side by side in the file
                reached, packets = next(waiting)
                to.mux(packets)
            packet.stream = copy
            to.mux(packet)
        for _, packets in waiting:
            to.mux(packets)
    on_status(say, 1.0)
    return target
