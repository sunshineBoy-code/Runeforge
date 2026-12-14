@echo off
setlocal
cd /d "%~dp0"
if not exist .env.local (
 copy /-Y .env.example .env.local
 echo Set your MySQL credentials, save the file and close Notepad.
 start /wait notepad.exe .env.local
)
call npm.cmd ci --replace-registry-host=always --registry=https://registry.npmjs.org --no-audit --no-fund
if errorlevel 1 goto fail
node --experimental-strip-types restore.mjs
if errorlevel 1 goto fail
call npm.cmd run db:check
if errorlevel 1 goto fail
call npm.cmd run build
if errorlevel 1 goto fail
call npm.cmd test
if errorlevel 1 goto fail
call Play.cmd
exit /b
:fail
echo Setup failed. See START-HERE.md.
pause
exit /b 1
