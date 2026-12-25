@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 22 or newer from https://nodejs.org/
  pause
  exit /b 1
)
node setup.js
if errorlevel 1 (
  pause
  exit /b 1
)
echo Website: http://localhost:3000
echo Admin: http://localhost:3000/admin
node server.js
pause
