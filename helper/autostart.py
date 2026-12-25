"""Run the helper hidden in the background, start it at Windows sign-in, and stop it again.

- Autostart is a shortcut in the user's Startup folder (no admin rights needed) that runs the
  base interpreter's pythonw.exe (no console window) with `--log-file`.
- `--stop` finds running helpers by their command line (python*.exe ... helper\\helper.py).

PowerShell does the Windows parts (shortcut via WScript.Shell, process list via CIM); values go
in through environment variables so paths never need quoting inside the script.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Optional

HELPER_DIR = Path(__file__).resolve().parent
HELPER_PY = HELPER_DIR / "helper.py"
LOG_FILE = HELPER_DIR / "cache" / "helper.log"
SHORTCUT_NAME = "lyric-viz helper.lnk"
NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0


def _powershell(script: str, **env: str) -> str:
    result = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True, text=True, env={**os.environ, **env}, creationflags=NO_WINDOW, timeout=30,
    )
    if result.returncode != 0:
        raise OSError(result.stderr.strip() or f"powershell exited with {result.returncode}")
    return result.stdout.strip()


def pythonw() -> Path:
    """The base interpreter's pythonw.exe (no console). Not the venv's: its pythonw.exe is a
    launcher that can start a console python.exe, which opens a terminal window at sign-in.
    helper.py loads the venv's packages itself when started this way."""
    for candidate in (Path(sys.base_prefix) / "pythonw.exe", Path(sys.executable).with_name("pythonw.exe")):
        if candidate.is_file():
            return candidate
    return Path(sys.executable)


def background_command() -> list[str]:
    return [str(pythonw()), str(HELPER_PY), "--log-file", str(LOG_FILE)]


def shortcut_path() -> Path:
    return Path(_powershell("[Environment]::GetFolderPath('Startup')")) / SHORTCUT_NAME


def install() -> Path:
    target, *args = background_command()
    arguments = " ".join(f'"{a}"' if " " in a or not a.startswith("--") else a for a in args)
    path = shortcut_path()
    _powershell(
        "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:LV_LNK);"
        "$s.TargetPath = $env:LV_TARGET; $s.Arguments = $env:LV_ARGS; $s.WorkingDirectory = $env:LV_DIR;"
        "$s.Description = 'lyric-viz helper: Spotify lyrics on two screens'; $s.Save()",
        LV_LNK=str(path), LV_TARGET=target, LV_ARGS=arguments, LV_DIR=str(HELPER_DIR),
    )
    return path


def uninstall() -> Optional[Path]:
    path = shortcut_path()
    if not path.exists():
        return None
    path.unlink()
    return path


def running_helpers() -> list[int]:
    """PIDs of running helpers (python.exe / pythonw.exe running this helper.py), not this process."""
    out = _powershell(
        "Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" |"
        " Select-Object ProcessId, ParentProcessId, CommandLine | ConvertTo-Json -Compress"
    )
    if not out:
        return []
    rows = json.loads(out)
    rows = rows if isinstance(rows, list) else [rows]
    absolute = str(HELPER_PY).lower()
    venv = str(HELPER_DIR / ".venv").lower()
    pids = []
    for row in rows:
        cmd = (row.get("CommandLine") or "").lower()
        if row.get("ProcessId") == os.getpid() or "--stop" in cmd or "--background" in cmd:
            continue
        # `...\helper\helper.py` anywhere, or this venv's interpreter running a relative `helper.py`.
        # (A venv python.exe is a launcher whose child is the real interpreter: taskkill /T gets both.)
        if absolute in cmd or (venv in cmd and re.search(r'(^|[\s"\\/])helper\.py\b', cmd)):
            pids.append(row["ProcessId"])
    return pids


def stop() -> list[int]:
    pids = running_helpers()
    for pid in pids:
        # /F: a pythonw process has no window to receive a polite close request.
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, creationflags=NO_WINDOW)
    return pids


def start_background() -> subprocess.Popen[bytes]:
    flags = 0
    if sys.platform == "win32":
        flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS
    return subprocess.Popen(
        background_command(), cwd=HELPER_DIR, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL, creationflags=flags,
    )
