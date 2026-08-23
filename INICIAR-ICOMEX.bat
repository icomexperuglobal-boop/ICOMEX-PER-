@echo off
setlocal

cd /d "%~dp0"

echo.
echo ==========================================
echo  ICOMEX PER - inicio local
echo ==========================================
echo.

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
  call npm.cmd install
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

echo.
echo La app se abrira en http://localhost:3000
echo Para detenerla, cierra esta ventana o presiona Ctrl+C.
echo.
start "" "http://localhost:3000"
call npm.cmd run dev

pause
