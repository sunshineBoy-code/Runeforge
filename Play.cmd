@echo off
setlocal
cd /d "%~dp0"
node launcher.mjs --open
if errorlevel 1 pause
