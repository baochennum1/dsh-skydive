@echo off
setlocal
cd /d "%~dp0"
title SkyDive - Windows
node.exe bench\windows\run.js
if errorlevel 1 (
  echo SkyDive could not finish. See the error above or docs\windows.md.
  pause
  exit /b 1
)
