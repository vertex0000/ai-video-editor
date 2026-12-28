"""Gets the speech AI onto this computer. Says how far the download is, and goes on where it stopped when the internet drops."""

from __future__ import annotations

import hashlib
import os
import sys
import time
from pathlib import Path
from threading import Lock

WANTED = ("config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.json", "vocabulary.txt")
TRIES = 8  # in a row without a single new byte
_one_at_a_time = Lock()


def home() -> Path:
    """Where the editor keeps its things on this computer."""
    if os.name == "nt":
        return Path(os.environ["LOCALAPPDATA"], "AI Video Editor data")
    return Path.home() / ".cache" / "ai-video-editor"


def _home() -> Path:
    return home() / "speech"


def _from_before(size: str) -> str | None:
    """The folder where earlier versions put it, if the download was complete."""
    from faster_whisper import download_model

    try:
        folder = Path(download_model(size, local_files_only=True))
    except Exception:  # noqa: BLE001 - it isn't there
        return None
    return str(folder) if (folder / "model.bin").is_file() else None


def _fetch(client, url: str, part: Path, size: int, tell) -> None:
    """Download into part, from where it stopped. tell(bytes) is called with the size so far."""
    failed = 0
    while (have := part.stat().st_size if part.is_file() else 0) < size:
        try:
            headers = {"Range": f"bytes={have}-", "Accept-Encoding": "identity"}
            with client.stream("GET", url, headers=headers, follow_redirects=True, timeout=30) as answer:
                answer.raise_for_status()
                if have and answer.status_code != 206:  # it sends the whole file again
                    have = 0
                with part.open("ab" if have else "wb") as f:
                    for data in answer.iter_bytes(1 << 20):
                        f.write(data)
                        have += len(data)
                        failed = 0
                        tell(have)
        except OSError as err:  # the disk, not the internet
            raise RuntimeError(f"The speech AI could not be saved: {err}") from err
        except Exception as err:
            if not type(err).__module__.startswith("http"):
                raise
            print(f"Speech AI download: {type(err).__name__}: {err}", file=sys.stderr)
        if have < size:
            failed += 1
            if failed >= TRIES:
                raise RuntimeError("The speech AI could not be downloaded, because the internet connection keeps dropping. Try again later: it goes on from where it stopped.")
            time.sleep(min(10, 2 * failed))


def is_here(size: str) -> bool:
    return (_home() / size / "complete").is_file() or _from_before(size) is not None


def model_folder(size: str, on_status=lambda text, value=None: None) -> str:
    """The folder with this speech AI. Downloads it the first time."""
    folder = _home() / size
    if (folder / "complete").is_file():
        return str(folder)
    if found := _from_before(size):
        return found
    from faster_whisper.utils import _MODELS
    from huggingface_hub import HfApi, get_session, hf_hub_url

    on_status("Getting ready to download the speech AI")
    with _one_at_a_time:
        if (folder / "complete").is_file():
            return str(folder)
        repo = _MODELS[size]
        try:
            files = [f for f in HfApi().model_info(repo, files_metadata=True, timeout=30).siblings if f.rfilename in WANTED]
        except Exception as err:
            raise RuntimeError(f"The speech AI could not be downloaded. Is this computer online? ({type(err).__name__})") from err
        folder.mkdir(parents=True, exist_ok=True)
        total, before = sum(f.size for f in files), 0
        for f in files:
            whole, part = folder / f.rfilename, folder / f"{f.rfilename}.part"
            if not whole.is_file():
                def tell(have: int, before: int = before) -> None:
                    done = before + have
                    on_status(f"Downloading the speech AI, only this once: {done // 10**6} of {total // 10**6} MB", done / total)

                _fetch(get_session(), hf_hub_url(repo, f.rfilename), part, f.size, tell)
                if f.lfs:
                    on_status("Checking the download")
                    with part.open("rb") as data:
                        right = hashlib.file_digest(data, "sha256").hexdigest() == f.lfs.sha256
                    if not right:
                        part.unlink()
                        raise RuntimeError("The speech AI arrived damaged. Try again.")
                part.replace(whole)
            before += f.size
        (folder / "complete").touch()
    return str(folder)
