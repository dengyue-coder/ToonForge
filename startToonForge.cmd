@echo off
chcp 65001 >nul
cd /d "%~dp0"

if exist "build\server\index.js" goto run

echo 首次运行，正在构建 ToonForge，请稍候...
call npx -y bun run build:server
if errorlevel 1 (
  echo 构建失败，请保留上面的错误信息。
  pause
  exit /b 1
)

:run
powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }" >nul 2>nul
if not errorlevel 1 (
  echo ToonForge 已在运行，正在打开页面...
  start "" "http://localhost:3000"
  exit /b 0
)

set TOONFLOW_SERVER_PORT=3000
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
cd /d "%~dp0apps\server"
npx -y bun ..\..\build\server\index.js
