# Gera Instalar-Apdata-Ponto.exe (executar em um PC Windows com Python 3).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Find-Python {
    @("py", "python", "python3") | ForEach-Object {
        $cmd = Get-Command $_ -ErrorAction SilentlyContinue
        if ($cmd) { return $cmd.Source }
    }
    return $null
}

$python = Find-Python
if (-not $python) {
    Write-Host "Python 3 não encontrado. Instale em https://www.python.org/downloads/" -ForegroundColor Red
    exit 1
}

& $python -m pip install --upgrade pip pyinstaller
& $python -m PyInstaller --noconfirm --clean ".\apdata-ponto-installer.spec"

$built = Join-Path $PSScriptRoot "dist\Instalar-Apdata-Ponto.exe"
if (-not (Test-Path $built)) {
    Write-Host "Falha ao gerar o executável." -ForegroundColor Red
    exit 1
}

$dest = Join-Path $PSScriptRoot "Instalar-Apdata-Ponto.exe"
Copy-Item -Path $built -Destination $dest -Force

Write-Host ""
Write-Host "Pronto:" -ForegroundColor Green
Write-Host "  $dest"
Write-Host ""
Write-Host "Distribua Instalar-Apdata-Ponto.exe com Instalar-Apdata-Ponto.cmd (opcional)."