# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path

block_cipher = None
spec_dir = Path(SPECPATH)
project_root = spec_dir.parent

extension_files = (
    "manifest.json",
    "content.js",
    "content.css",
    "popup.html",
    "popup.css",
    "popup.js",
    "apdata-shared.js",
)

datas = [(str(project_root / name), ".") for name in extension_files]
icons_dir = project_root / "icons"
if icons_dir.is_dir():
    datas.append((str(icons_dir), "icons"))

a = Analysis(
    [str(spec_dir / "install.py")],
    pathex=[str(spec_dir)],
    binaries=[],
    datas=datas,
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="Instalar-Apdata-Ponto",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(icons_dir / "icon128.png") if (icons_dir / "icon128.png").is_file() else None,
)