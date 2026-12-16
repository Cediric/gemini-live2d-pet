@echo off
chcp 65001 >nul
setlocal
title Gemini娘 · Live2D AI Desktop Pet
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18+ 后重试。
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [提示] 首次运行，正在安装依赖 ^(npm install^)...
  call npm install
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络或手动运行 npm install。
    pause
    exit /b 1
  )
)

set "ELECTRON_RUN_AS_NODE="
node scripts\launch-pet.mjs --prod %*
if errorlevel 1 (
  echo.
  echo [错误] Gemini娘桌宠启动失败，请查看上方日志信息。
  pause
  exit /b 1
)
endlocal
