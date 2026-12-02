@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  set "SITE_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
) else (
  set "SITE_NODE=node"
)
"%SITE_NODE%" "%~dp0scripts\launch-local.mjs"
if errorlevel 1 pause
