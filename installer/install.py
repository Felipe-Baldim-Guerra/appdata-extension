#!/usr/bin/env python3
from __future__ import annotations

import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, ttk

PRODUCT_NAME = "Apdata Ponto"
EXTENSION_DIR_NAME = "apdata-ponto-extension"
LOGIN_URL = "https://cliente.apdata.com.br/trimais/apdist/auth/login"

INSTALLER_DIR = Path(__file__).resolve().parent

EXTENSION_FILES = (
    "manifest.json",
    "content.js",
    "content.css",
    "popup.html",
    "popup.css",
    "popup.js",
    "apdata-shared.js",
)

class BrowserOption:
    def __init__(self, key: str, label: str, executable: Path | None):
        self.key = key
        self.label = label
        self.executable = executable


def resolve_source_dir() -> Path:
    candidates: list[Path] = []
    if getattr(sys, "frozen", False):
        meipass = Path(getattr(sys, "_MEIPASS", ""))
        if meipass:
            candidates.append(meipass)
        exe_dir = Path(sys.executable).resolve().parent
        candidates.extend([exe_dir, exe_dir.parent])
    else:
        candidates.append(INSTALLER_DIR.parent)
    for candidate in candidates:
        if candidate and (candidate / "manifest.json").is_file():
            return candidate
    return INSTALLER_DIR.parent


SOURCE_DIR = resolve_source_dir()


def is_windows() -> bool:
    return platform.system() == "Windows"


def install_dir() -> Path:
    if is_windows():
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(base) / PRODUCT_NAME / EXTENSION_DIR_NAME
    return Path.home() / ".local" / "share" / PRODUCT_NAME / EXTENSION_DIR_NAME


def desktop_entry_path() -> Path:
    if is_windows():
        return (
            Path(os.environ.get("USERPROFILE", str(Path.home())))
            / "Desktop"
            / f"{PRODUCT_NAME}.lnk"
        )
    return Path.home() / ".local" / "share" / "applications" / "apdata-ponto.desktop"


def start_menu_dir() -> Path:
    if is_windows():
        return (
            Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
            / "Microsoft"
            / "Windows"
            / "Start Menu"
            / "Programs"
        )
    return Path.home() / ".local" / "share" / "applications"


def win_path_candidates() -> list[tuple[str, str, Path]]:
    roots = [
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")),
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")),
        Path(os.environ.get("LOCALAPPDATA", "")),
    ]
    candidates = [
        ("chrome", "Google Chrome", Path("Google/Chrome/Application/chrome.exe")),
        ("edge", "Microsoft Edge", Path("Microsoft/Edge/Application/msedge.exe")),
        ("brave", "Brave", Path("BraveSoftware/Brave-Browser/Application/brave.exe")),
        ("chromium", "Chromium", Path("Chromium/Application/chrome.exe")),
        ("chrome-portable", "Google Chrome", Path("Google/Chrome/Application/chrome.exe")),
    ]
    found: list[tuple[str, str, Path]] = []
    seen: set[Path] = set()
    for root in roots:
        if not root:
            continue
        for key, label, rel in candidates:
            exe = root / rel
            if exe.is_file() and exe not in seen:
                seen.add(exe)
                found.append((key, label, exe))
    return found


def linux_path_candidates() -> list[tuple[str, str, Path]]:
    names = [
        ("chrome", "Google Chrome", ("google-chrome-stable", "google-chrome", "chrome")),
        ("edge", "Microsoft Edge", ("microsoft-edge-stable", "microsoft-edge")),
        ("brave", "Brave", ("brave-browser", "brave")),
        ("chromium", "Chromium", ("chromium", "chromium-browser", "google-chromium")),
    ]
    found: list[tuple[str, str, Path]] = []
    for key, label, binaries in names:
        for binary in binaries:
            exe = shutil.which(binary)
            if not exe:
                continue
            path = Path(exe)
            found.append((key, label, path))
            break
    return found


def detect_browsers() -> list[BrowserOption]:
    rows = win_path_candidates() if is_windows() else linux_path_candidates()
    options: list[BrowserOption] = []
    seen_labels: set[str] = set()
    for key, label, exe in rows:
        dedupe = f"{label}:{exe}"
        if dedupe in seen_labels:
            continue
        seen_labels.add(dedupe)
        options.append(BrowserOption(str(exe), f"{label} ({exe})", exe))
    return options


def copy_extension(target: Path) -> None:
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True, exist_ok=True)

    for name in EXTENSION_FILES:
        src = SOURCE_DIR / name
        if not src.is_file():
            raise FileNotFoundError(f"Arquivo ausente na extensão: {name}")
        shutil.copy2(src, target / name)

    icons_src = SOURCE_DIR / "icons"
    if icons_src.is_dir():
        shutil.copytree(icons_src, target / "icons")
    else:
        (target / "icons").mkdir(parents=True, exist_ok=True)


def chrome_command(browser: BrowserOption, extension_path: Path) -> list[str]:
    return [
        str(browser.executable),
        f'--load-extension={extension_path}',
        "--new-window",
        LOGIN_URL,
    ]


def create_linux_launchers(browser: BrowserOption, extension_path: Path) -> list[Path]:
    icon_path = extension_path / "icons" / "icon128.png"
    if not icon_path.is_file():
        icon_path = extension_path / "icons" / "icon48.png"

    exec_line = " ".join(
        [
            sh_quote(str(browser.executable)),
            sh_quote(f"--load-extension={extension_path}"),
            sh_quote(LOGIN_URL),
        ]
    )

    desktop = f"""[Desktop Entry]
Type=Application
Version=1.0
Name={PRODUCT_NAME}
Comment=Abre o portal Apdata com a extensão de ponto já carregada
Exec={exec_line}
Icon={icon_path if icon_path.is_file() else "preferences-system-time"}
Terminal=false
Categories=Office;
StartupNotify=true
"""

    app_dir = start_menu_dir()
    app_dir.mkdir(parents=True, exist_ok=True)
    desktop_file = app_dir / "apdata-ponto.desktop"
    desktop_file.write_text(desktop, encoding="utf-8")
    desktop_file.chmod(0o755)

    desktop_shortcut = desktop_entry_path()
    desktop_shortcut.parent.mkdir(parents=True, exist_ok=True)
    desktop_shortcut.write_text(desktop, encoding="utf-8")
    desktop_shortcut.chmod(0o755)

    return [desktop_file, desktop_shortcut]


def sh_quote(value: str) -> str:
    if re.fullmatch(r"[A-Za-z0-9_@%+=:,./-]+", value):
        return value
    return "'" + value.replace("'", "'\\''") + "'"


def create_windows_shortcuts(browser: BrowserOption, extension_path: Path) -> list[Path]:
    targets = [
        desktop_entry_path(),
        start_menu_dir() / f"{PRODUCT_NAME}.lnk",
    ]

    ps_body = r"""
param(
    [string]$ShortcutPath,
    [string]$TargetPath,
    [string]$Arguments,
    [string]$IconPath
)
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($ShortcutPath)
$shortcut.TargetPath = $TargetPath
$shortcut.Arguments = $Arguments
$shortcut.IconLocation = $IconPath
$shortcut.WorkingDirectory = Split-Path $TargetPath
$shortcut.Save()
""".strip()
    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        suffix=".ps1",
        prefix="apdata-shortcut-",
        delete=False,
    ) as handle:
        handle.write(ps_body)
        ps_script = Path(handle.name)

    args = f'--load-extension="{extension_path}" --new-window "{LOGIN_URL}"'
    icon = extension_path / "icons" / "icon128.png"
    if not icon.is_file():
        icon = browser.executable

    created: list[Path] = []
    for shortcut in targets:
        shortcut.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(ps_script),
                "-ShortcutPath",
                str(shortcut),
                "-TargetPath",
                str(browser.executable),
                "-Arguments",
                args,
                "-IconPath",
                str(icon),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        created.append(shortcut)
    try:
        ps_script.unlink(missing_ok=True)
    except OSError:
        pass
    return created


def install_selected(browser: BrowserOption) -> tuple[Path, list[Path]]:
    if browser.executable is None or not browser.executable.is_file():
        raise FileNotFoundError("Navegador não encontrado neste computador.")

    target = install_dir()
    copy_extension(target)
    launchers = (
        create_windows_shortcuts(browser, target)
        if is_windows()
        else create_linux_launchers(browser, target)
    )
    return target, launchers


class InstallerApp:
    def __init__(self) -> None:
        self.root = tk.Tk()
        self.root.title(f"Instalar {PRODUCT_NAME}")
        self.root.geometry("560x420")
        self.root.minsize(520, 380)
        self.root.configure(bg="#efefef")

        self.selected_key = tk.StringVar()
        self.browsers = detect_browsers()

        self._build_ui()
        if self.browsers:
            self.selected_key.set(self.browsers[0].key)

    def _build_ui(self) -> None:
        header = tk.Frame(self.root, bg="#efefef")
        header.pack(fill="x", padx=24, pady=(22, 8))

        title = tk.Label(
            header,
            text=f"Instalar {PRODUCT_NAME}",
            font=("Segoe UI", 18, "bold"),
            bg="#efefef",
            fg="#1a1a1a",
        )
        title.pack(anchor="w")

        subtitle = tk.Label(
            header,
            text=(
                "Escolha o navegador e clique em Instalar.\n"
                "Depois, use o atalho criado — a extensão entra automaticamente."
            ),
            justify="left",
            font=("Segoe UI", 11),
            bg="#efefef",
            fg="#3a3a3a",
        )
        subtitle.pack(anchor="w", pady=(8, 0))

        body = tk.Frame(self.root, bg="#efefef")
        body.pack(fill="both", expand=True, padx=24, pady=12)

        label = tk.Label(
            body,
            text="Qual navegador você usa?",
            font=("Segoe UI", 11, "bold"),
            bg="#efefef",
            fg="#1f8f3a",
        )
        label.pack(anchor="w")

        if not self.browsers:
            empty = tk.Label(
                body,
                text="Nenhum Chrome, Edge, Brave ou Chromium foi encontrado neste computador.",
                wraplength=480,
                justify="left",
                font=("Segoe UI", 11),
                bg="#efefef",
                fg="#c62828",
            )
            empty.pack(anchor="w", pady=(12, 0))
        else:
            for browser in self.browsers:
                rb = ttk.Radiobutton(body, text=browser.label, value=browser.key, variable=self.selected_key)
                rb.pack(anchor="w", pady=4)

        note = tk.Label(
            body,
            text=(
                "Importante: abra sempre pelo atalho “Apdata Ponto”.\n"
                "Se abrir o navegador normal, a extensão não aparece."
            ),
            justify="left",
            wraplength=500,
            font=("Segoe UI", 10),
            bg="#efefef",
            fg="#555",
        )
        note.pack(anchor="w", pady=(16, 0))

        footer = tk.Frame(self.root, bg="#efefef")
        footer.pack(fill="x", padx=24, pady=(0, 24))

        install_btn = tk.Button(
            footer,
            text="Instalar",
            command=self.on_install,
            bg="#1f8f3a",
            fg="white",
            activebackground="#187a31",
            activeforeground="white",
            font=("Segoe UI", 12, "bold"),
            relief="flat",
            padx=18,
            pady=10,
        )
        install_btn.pack(fill="x")

    def selected_browser(self) -> BrowserOption | None:
        selected = self.selected_key.get()
        for browser in self.browsers:
            if browser.key == selected:
                return browser
        return None

    def on_install(self) -> None:
        browser = self.selected_browser()
        if not browser:
            messagebox.showerror(PRODUCT_NAME, "Instale o Google Chrome, Edge, Brave ou Chromium e tente novamente.")
            return
        try:
            extension_path, launchers = install_selected(browser)
        except Exception as error:  # noqa: BLE001 - show error to end user
            messagebox.showerror(PRODUCT_NAME, f"Não foi possível instalar.\n\n{error}")
            return

        launcher_list = "\n".join(f"• {path}" for path in launchers)
        messagebox.showinfo(
            PRODUCT_NAME,
            (
                "Instalação concluída.\n\n"
                f"Pasta da extensão:\n{extension_path}\n\n"
                f"Atalhos criados:\n{launcher_list}\n\n"
                "Da próxima vez, abra o portal Apdata pelo atalho “Apdata Ponto”."
            ),
        )

        if messagebox.askyesno(PRODUCT_NAME, "Abrir o Apdata agora com a extensão?"):
            try:
                subprocess.Popen(chrome_command(browser, extension_path), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except Exception as error:  # noqa: BLE001
                messagebox.showwarning(PRODUCT_NAME, f"Atalhos criados, mas não abriu agora:\n{error}")


def main() -> int:
    if not SOURCE_DIR.joinpath("manifest.json").is_file():
        messagebox.showerror(PRODUCT_NAME, f"Pasta da extensão inválida:\n{SOURCE_DIR}")
        return 1
    app = InstallerApp()
    app.root.mainloop()
    return 0


if __name__ == "__main__":
    sys.exit(main())