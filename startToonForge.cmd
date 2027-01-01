@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "build\server\index.js" (
  echo 首次运行，正在构建 ToonForge，请稍候...
  call npx -y bun run build:server
  if errorlevel 1 exit /b 1
)
set TOONFLOW_SERVER_PORT=3000
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
cd /d "%~dp0apps\server"
npx -y bun ..\..\build\server\index.js
