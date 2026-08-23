@echo off
setlocal

cd /d "%~dp0"

echo.
echo ==========================================
echo  ICOMEX PER - inicio local
echo ==========================================
echo.

if not exist "package.json" (
  echo No se encontro package.json en esta carpeta.
  echo.
  echo IMPORTANTE:
  echo No abras este archivo desde WinRAR, ZIP o una carpeta temporal.
  echo Primero extrae/copiala carpeta completa del proyecto y luego abre:
  echo INICIAR-ICOMEX.bat
  echo.
  echo Carpeta actual:
  echo %cd%
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js no esta instalado.
  echo Descargalo desde: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo npm no esta disponible. Reinstala Node.js desde https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias...
  call npm.cmd install --strict-ssl=false
  if errorlevel 1 (
    echo.
    echo Error instalando dependencias.
    pause
    exit /b 1
  )
)

if not exist "data\rsl.db" (
  echo Preparando base de datos y proyecto demo...
  call npm.cmd run setup
  if errorlevel 1 (
    echo.
    echo Error preparando la base de datos.
    pause
    exit /b 1
  )
)

if exist ".next" (
  echo Limpiando cache anterior de Next.js...
  rmdir /s /q ".next"
)

for /f %%P in ('powershell -NoProfile -Command "$p=3000; while (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) { $p++ }; $p"') do set PORT=%%P

echo.
echo La app se abrira en http://localhost:%PORT%
echo Para detenerla, cierra esta ventana o presiona Ctrl+C.
echo.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 10; Start-Process 'http://localhost:%PORT%'"
call npm.cmd run dev -- --hostname 127.0.0.1 --port %PORT%

pause
