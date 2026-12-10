@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 20 or newer is required for this one-time model setup.
 echo Install it from https://nodejs.org/en/download
 pause
 exit /b 1
)
node install-neural.mjs --art
if errorlevel 1 (
 echo Some models failed to download. Run this file again to retry; verified downloads will be reused.
 pause
 exit /b 1
)
echo All model files installed. Load or reload this folder in chrome://extensions/.
pause
