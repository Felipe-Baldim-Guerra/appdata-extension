@echo off
setlocal
cd /d "%~dp0"

if exist "%~dp0Instalar-Apdata-Ponto.exe" (
  start "" "%~dp0Instalar-Apdata-Ponto.exe"
  goto :eof
)

if exist "%~dp0dist\Instalar-Apdata-Ponto.exe" (
  start "" "%~dp0dist\Instalar-Apdata-Ponto.exe"
  goto :eof
)

where py >nul 2>nul && (
  py -3 "%~dp0install.py"
  goto :eof
)

where python >nul 2>nul && (
  python "%~dp0install.py"
  goto :eof
)

where python3 >nul 2>nul && (
  python3 "%~dp0install.py"
  goto :eof
)

echo.
echo Nao foi encontrado Instalar-Apdata-Ponto.exe nesta pasta.
echo Peça ao TI para gerar o .exe com build-windows.ps1
echo ou instale Python 3 e execute install.py.
echo.
pause