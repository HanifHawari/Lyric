"""`lyric`: turn lyric-viz on and off from any PowerShell / cmd window.

    lyric            turn on (helper runs hidden in the background; the PowerShell window can be closed)
    lyric off        turn off
    lyric restart    off + on (after a code update)
    lyric status     is it on?
    lyric log        last lines of helper/cache/helper.log

Setup (once): `.\\.venv\\Scripts\\python.exe lyric.py install` writes a small `lyric.cmd` into
~/.local/bin (added to the user PATH if it is not there yet). `lyric.py uninstall` removes it.
"""
from __future__ import annotations

import ctypes
import io
import os
import sys
import winreg
from pathlib import Path

import autostart

USER_BIN = Path.home() / ".local" / "bin"
SHIM = USER_BIN / "lyric.cmd"
WEB_INDEX = autostart.HELPER_DIR.parent / "web" / "dist" / "index.html"
VENV_PYTHON = autostart.HELPER_DIR / ".venv" / "Scripts" / "python.exe"


def say(text: str = "") -> None:
    print(text, flush=True)


def turn_on() -> int:
    running = autostart.running_helpers()
    if running:
        say(f"lyric-viz sudah nyala (PID {', '.join(map(str, running))}). Putar lagu di Spotify.")
        return 0
    if not WEB_INDEX.is_file():
        say("Halaman web belum di-build. Sekali saja: cd web, lalu npm run build.")
        return 1
    proc = autostart.start_background()
    say(f"lyric-viz nyala (PID {proc.pid}).")
    say("Putar lagu di Spotify: layar monitor + laptop terbuka sendiri, fullscreen.")
    say("Cuma laptop? Satu jendela dibelah dua (kiri monitor, kanan laptop). Tombol S: belah dua / penuh.")
    say("Jendela PowerShell ini boleh ditutup. Matikan: lyric off")
    return 0


def turn_off() -> int:
    pids = autostart.stop()
    say(f"lyric-viz mati (PID {', '.join(map(str, pids))})." if pids else "lyric-viz memang sedang mati.")
    if pids:
        say("Jendela lirik yang masih terbuka bisa ditutup pakai Alt+F4.")
    return 0


def status() -> int:
    running = autostart.running_helpers()
    if running:
        say(f"lyric-viz NYALA (PID {', '.join(map(str, running))}), halaman: http://localhost:8765")
    else:
        say("lyric-viz MATI. Nyalakan: lyric")
    return 0


def show_log(lines: int = 30) -> int:
    log = autostart.LOG_FILE
    if not log.is_file():
        say("Belum ada log (lyric-viz belum pernah dinyalakan).")
        return 0
    tail = log.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:]
    say("\n".join(tail))
    say(f"\n({log})")
    return 0


# --- install: lyric.cmd on the user's PATH ---------------------------------------------------

def _user_path() -> tuple[str, int]:
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
        try:
            value, kind = winreg.QueryValueEx(key, "Path")  # raw: %VARS% stay unexpanded
            return str(value), kind
        except FileNotFoundError:
            return "", winreg.REG_EXPAND_SZ


def _path_has(path_value: str, folder: Path) -> bool:
    wanted = os.path.normcase(str(folder)).rstrip("\\")
    return any(os.path.normcase(os.path.expandvars(p)).rstrip("\\") == wanted for p in path_value.split(";") if p)


def _broadcast_environment_change() -> None:
    """Tell Explorer (and new terminals it starts) that the user PATH changed."""
    HWND_BROADCAST, WM_SETTINGCHANGE, SMTO_ABORTIFHUNG = 0xFFFF, 0x001A, 0x0002
    result = ctypes.c_ulong()
    ctypes.windll.user32.SendMessageTimeoutW(  # type: ignore[attr-defined]
        HWND_BROADCAST, WM_SETTINGCHANGE, 0, "Environment", SMTO_ABORTIFHUNG, 3000, ctypes.byref(result)
    )


def install() -> int:
    USER_BIN.mkdir(parents=True, exist_ok=True)
    SHIM.write_text(
        "@echo off\n"
        "rem lyric-viz: lyric [on|off|restart|status|log]  (written by helper\\lyric.py install)\n"
        f'"{VENV_PYTHON}" "{Path(__file__).resolve()}" %*\n',
        encoding="ascii",
        newline="\r\n",  # batch files want CRLF; written once, not doubled
    )
    say(f"Perintah dipasang: {SHIM}")
    path_value, kind = _user_path()
    if _path_has(path_value, USER_BIN):
        say("Folder itu sudah ada di PATH: `lyric` langsung bisa dipakai di PowerShell.")
    else:
        new_value = f"{path_value.rstrip(';')};{USER_BIN}" if path_value else str(USER_BIN)
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment", 0, winreg.KEY_SET_VALUE) as key:
            winreg.SetValueEx(key, "Path", 0, kind if kind in (winreg.REG_SZ, winreg.REG_EXPAND_SZ) else winreg.REG_EXPAND_SZ, new_value)
        _broadcast_environment_change()
        say(f"{USER_BIN} ditambahkan ke PATH. Buka jendela PowerShell baru, lalu ketik: lyric")
    return 0


def uninstall() -> int:
    if SHIM.is_file():
        SHIM.unlink()
        say(f"Perintah dihapus: {SHIM}")
    else:
        say("Perintah `lyric` memang belum dipasang.")
    return 0


HELP = """lyric           nyalakan lyric-viz (jalan di belakang, jendela PowerShell boleh ditutup)
lyric off       matikan
lyric restart   matikan lalu nyalakan lagi
lyric status    cek sedang nyala atau mati
lyric log       lihat log terakhir

Saat nyala: putar lagu di Spotify, layar monitor + laptop terbuka sendiri (fullscreen).
Cuma laptop (tanpa monitor): satu jendela dibelah dua, kiri = monitor, kanan = laptop.
Tombol S di jendela itu: ganti belah dua / layar monitor penuh."""

COMMANDS = {
    "on": turn_on, "nyala": turn_on, "start": turn_on,
    "off": turn_off, "mati": turn_off, "stop": turn_off,
    "status": status,
    "log": show_log,
    "install": install,
    "uninstall": uninstall,
}


def main(argv: list[str]) -> int:
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(errors="replace")  # track titles in the log can be any script
    command = argv[0].lower() if argv else "on"
    if command == "restart":
        turn_off()
        return turn_on()
    handler = COMMANDS.get(command)
    if handler is None:
        known_help = command in ("help", "bantuan", "-h", "--help", "/?")
        if not known_help:
            say(f"Perintah tidak dikenal: {command}\n")
        say(HELP)
        return 0 if known_help else 2
    try:
        return handler()
    except OSError as exc:
        say(f"Gagal: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
