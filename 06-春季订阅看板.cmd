@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" scripts\open-local-notes.mjs --spring
) else if exist ".maintenance\runtime\node.exe" (
  ".maintenance\runtime\node.exe" scripts\open-local-notes.mjs --spring
) else (
  node scripts\open-local-notes.mjs --spring
)
pause
